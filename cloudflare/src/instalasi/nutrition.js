// Audit 3: adult estimates only; these equations are not treatment prescriptions.
// Keep raw arithmetic until the display/persistence boundary.
export const BMI_KEMENKES='Kemenkes RI, Permenkes 41/2014 (dewasa)';
export function bmiIndonesia(bmi){
 if(!Number.isFinite(bmi)||bmi<=0)throw Error('BB atau TB tidak menghasilkan IMT yang valid.');
 return bmi<17?'Sangat Kurus':bmi<18.5?'Kurus':bmi<=25?'Normal':bmi<=27?'Gemuk (Overweight)':'Obesitas';
}
// Shared measurement preview uses the same raw IMT and modified Broca arithmetic.
export function adultAnthropometry({bb,tb,jk}){
 if(![bb,tb].every(Number.isFinite)||bb<=0||bb>1000||tb<=0||tb>300)return {imt:null,bbi:null};
 const imt=bb/(tb/100)**2;
 const validSex=['Laki - Laki','Perempuan'].includes(jk);
 const broca=validSex?(tb-100)*(tb<(jk==='Laki - Laki'?160:150)?1:.9):null;
 return {imt:Number.isFinite(imt)&&imt>0?imt:null,bbi:broca>0&&Number.isFinite(broca)?broca:null};
}
export function adultNutrition({bb,tb,usia,jk,metodeBMR,aktivitas,faktorStres}){
 if(![bb,tb,usia,aktivitas,faktorStres].every(Number.isFinite)||bb<=0||bb>1000||tb<=0||tb>300||!Number.isInteger(usia)||usia<18||usia>130||![1.2,1.375,1.55,1.725].includes(aktivitas)||![1,1.1,1.2,1.3].includes(faktorStres))
  throw Error('BB, TB, usia atau faktor perhitungan tidak valid. Periksa satuan kg, cm dan tahun.');
 if(!['Laki - Laki','Perempuan'].includes(jk))throw Error('Jenis kelamin tidak valid.');
 if(metodeBMR==='perkeni')throw Error('Metode PERKENI lama belum memuat seluruh koreksi pedoman diabetes. Pilih metode estimasi lain atau konsultasikan protokol klinis.');
 if(!['mifflin','harris'].includes(metodeBMR))throw Error('Metode BMR tidak valid.');
 const male=jk==='Laki - Laki',{imt,bbi}=adultAnthropometry({bb,tb,jk}),statusGizi=bmiIndonesia(imt);
 const bmr=metodeBMR==='mifflin'?10*bb+6.25*tb-5*usia+(male?5:-161)
  :male?88.362+13.397*bb+4.799*tb-5.677*usia:447.593+9.247*bb+3.098*tb-4.330*usia;
 const tdee=bmr*aktivitas*faktorStres,protein=tdee*.15/4,lemak=tdee*.25/9,karbo=tdee*.60/4,air=bb*30;
 if(![imt,bmr,tdee,protein,lemak,karbo,air].every(Number.isFinite)||imt<=0||bmr<=0||tdee<=0)throw Error('Data pengukuran tidak menghasilkan nilai perhitungan yang valid.');
 const notes=['Estimasi, bukan preskripsi. Faktor aktivitas/stres dan kebutuhan individual perlu dikaji sesuai protokol klinis.'];
 if(metodeBMR==='mifflin'&&(usia<19||usia>78))notes.push('Usia di luar rentang 19–78 tahun pada penelitian asli Mifflin-St Jeor.');
 if(bbi===null)notes.push('Broca tidak menghasilkan BBI positif; BBI tidak tersedia.');
 return {imt,bbi,statusGizi,bmr,tdee,protein,lemak,karbo,air,notes};
}

// Manual/custom totals are handled independently; all existing automatic equations remain unchanged.
export function adultEnergyNutrition(input,energySource,calculateEnergy){
 if(!['manual','custom'].includes(input.metodeBMR))return adultNutrition(input);
 const {bb,tb,usia,jk,metodeBMR}=input;
 if(![bb,tb,usia].every(Number.isFinite)||bb<=0||bb>1000||tb<=0||tb>300||!Number.isInteger(usia)||usia<18||usia>130)
  throw Error('BB, TB, usia atau faktor perhitungan tidak valid. Periksa satuan kg, cm dan tahun.');
 if(!['Laki - Laki','Perempuan'].includes(jk))throw Error('Jenis kelamin tidak valid.');
 const {imt,bbi}=adultAnthropometry({bb,tb,jk}),statusGizi=bmiIndonesia(imt);
 const source=calculateEnergy(energySource,metodeBMR,{BB:bb,TB:tb,USIA:usia,BBI:bbi});
 const notes=['Total energi hasil perhitungan petugas, bukan REE/BMR atau metode tervalidasi otomatis. Faktor aktivitas/stres tidak dikalikan kembali. Perlu verifikasi klinis sesuai protokol.'];
 if(bbi===null)notes.push('Broca tidak menghasilkan BBI positif; BBI tidak tersedia.');
 return {imt,bbi,statusGizi,bmr:null,tdee:source.total,air:bb*30,notes,source};
}
