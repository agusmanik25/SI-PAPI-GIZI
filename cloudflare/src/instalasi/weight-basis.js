// Standalone calculator scenarios. Never imported by the clinical adult assessment engine.
export function selectWeightBasis(actual,bbi,basis,coefficient){
 if(!Number.isFinite(actual)||actual<=0||actual>1000)throw Error('BB aktual tidak valid.');
 if(basis==='actual')return actual;
 if(!Number.isFinite(bbi)||bbi<=0||bbi>1000)throw Error('BBI tidak tersedia.');
 if(basis==='bbi')return bbi;
 if(basis!=='adjusted'||typeof coefficient!=='number'||!Number.isFinite(coefficient)||coefficient<0||coefficient>1)throw Error('Tentukan faktor koreksi 0–1 sesuai protokol yang diperiksa.');
 return bbi+coefficient*(actual-bbi);
}
