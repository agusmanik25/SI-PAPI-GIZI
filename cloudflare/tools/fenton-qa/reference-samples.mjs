// Manual observed calculator display, 18 Dec 2026.
// https://fentongrowth.ca/Index, Growth Monitoring, API Software Version 2.1.3.0.
// Fictional GA at birth 28+0. Not patient records, not an official LMS table.
export const REFERENCE_SAMPLES=Object.freeze([
 {sex:'M',age:17,values:{w:1400,l:40,h:28},expected:{w:[-.513,30],l:[-.053,48],h:[-.103,46]}},
 {sex:'F',age:17,values:{w:1400,l:40,h:28},expected:{w:[-.169,43],l:[.243,60],h:[.216,59]}},
 {sex:'M',age:154,values:{w:5100,l:56,h:39},expected:{w:[-.945,17],l:[-1.496,7],h:[-.342,37]}},
 {sex:'F',age:154,values:{w:5100,l:56,h:39},expected:{w:[-.258,40],l:[-.780,22],h:[.391,65]}}
]);
