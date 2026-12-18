#!/usr/bin/env python3
"""Offline audit from original WHO workbooks, no patient input. Python openpyxl + Node 22+."""
from pathlib import Path
import argparse
import hashlib
import json
import math
import subprocess
import tempfile
from datetime import date, timedelta

HERE = Path(__file__).resolve().parent
MANIFEST = json.loads((HERE / "sources.json").read_text())
KEY_KIND = {"BBU":"w", "TBU":"l", "LKU":"h", "IMTU":"bm", "BBPB":"wl", "BBTB":"wl"}
FLAG_LIMITS = {"w":(-6,5), "l":(-6,6), "h":(-5,5), "wl":(-5,5), "bm":(-5,5)}

def source_rows(directory):
    from openpyxl import load_workbook
    tables = {}
    for key, spec in MANIFEST["tables"].items():
        path = directory / spec["file"]
        assert hashlib.sha256(path.read_bytes()).hexdigest() == spec["sha256"], f"Hash mismatch: {path}"
        wb = load_workbook(path, read_only=True, data_only=True)
        rows = list(wb.active.values)
        wb.close()
        assert rows[0][1:] == ("L","M","S","SD4neg","SD3neg","SD2neg","SD1neg","SD0","SD1","SD2","SD3","SD4")
        rows = rows[1:]
        assert len(rows) == spec["rows"]
        for i, row in enumerate(rows):
            assert len(row) == 13 and all(isinstance(v,(int,float)) and math.isfinite(v) for v in row)
            assert abs(row[0] - (spec["first"]+i*spec["step"])) < 1e-8
            assert row[2] > 0 and row[3] > 0
        tables[key] = rows
    return tables

def independent_ref(tables, key, x):
    spec=MANIFEST["tables"][key]
    if x < spec["first"] or x > spec["last"]: return None
    pos=round((x-spec["first"])/spec["step"], 8)
    a=math.floor(pos); frac=pos-a
    arow=tables[key][a][1:4]
    brow=tables[key][min(a+1,len(tables[key])-1)][1:4]
    return [u+frac*(v-u) for u,v in zip(arow,brow)]

def independent_score(ref, x, kind):
    if ref is None or x is None or x <= 0: return None
    L,M,S=ref
    def sd(z): return M*(1+L*S*z)**(1/L) if L else M*math.exp(S*z)
    if kind in ("w","wl","bm") and x<sd(-3):
        z=-3+(x-sd(-3))/(sd(-2)-sd(-3))
    elif kind in ("w","wl","bm") and x>sd(3):
        z=3+(x-sd(3))/(sd(3)-sd(2))
    else: z=((x/M)**L-1)/(L*S) if L else math.log(x/M)/S
    lo,hi=FLAG_LIMITS[kind]
    return {"z":z,"flag":z<lo or z>hi}

def synthetic_observations(tables):
    dob=date(2020,1,1)
    ages=[0,1,7,44,91,100,183,365,730,731,987,1095,1522,1600,1826,1827,1856,1857]
    cases=[]
    for sex in "MF":
        for i,day in enumerate(ages):
            # Deliberately synthetic inputs, including outlying measurements; never patient values.
            basis=min(day,1856)
            ref=[independent_ref(tables,k+sex,basis) for k in ("BBU","TBU","LKU")]
            kg=round(ref[0][1]*[0.4,0.75,1.0,1.1,1.6,2.0][i%6],3)
            length=round(ref[1][1] + [0.03,1.27,-2.07][i%3],2)
            head=round(ref[2][1]+[1.23,-1.01,0.03][i%3],2)
            d=(dob+timedelta(days=day)).isoformat()
            f={"sex":sex,"dob":dob.isoformat(),"gw":"40","gd":"0"}
            e={"d":d,"w":round(kg*1000),"l":length,"h":head}
            kg=e["w"]/1000
            refs={k:None for k in ("w","l","h","wl","bm")}
            if day<=1856:
                for k,ky,x in [("w","BBU",kg),("l","TBU",length),("h","LKU",head),("bm","IMTU",kg/(length/100)**2)]:
                    refs[k]=independent_score(independent_ref(tables,ky+sex,day),x,k)
                refs["wl"]=independent_score(independent_ref(tables,("BBPB" if day<731 else "BBTB")+sex,length),kg,"wl")
            cases.append({"f":f,"e":e,"expected":refs,"age":day})
    # Explicit missing measurements and zero (legacy missing convention).
    for sex in "MF":
        cases.append({"f":{"sex":sex,"dob":dob.isoformat(),"gw":"40","gd":"0"},"e":{"d":(dob+timedelta(days=100)).isoformat(),"w":0,"l":"","h":None},"expected":{k:None for k in ("w","l","h","wl","bm")},"age":100})
    return cases

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("directory",type=Path,help="Directory with original 12 files matching sources.json")
    parser.add_argument("--report",type=Path)
    args=parser.parse_args()
    tables=source_rows(args.directory)
    data={"tables":tables,"cases":synthetic_observations(tables)}
    with tempfile.TemporaryDirectory() as td:
        p=Path(td)/"vectors.json"; p.write_text(json.dumps(data,separators=(",",":")))
        output=subprocess.check_output(["node",str(HERE/"verify-who.mjs"),str(p)],text=True)
    if args.report: args.report.write_text(output)
    print(output,end="")
if __name__=="__main__": main()
