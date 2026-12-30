// Copies the three libraries the page uses out of node_modules.
const fs=require('fs'),path=require('path'),n=path.join(__dirname,'..','node_modules'),a=path.join(__dirname,'..','app');
for(const [from,to] of [['docx/dist/index.iife.js','docx.js'],['jszip/dist/jszip.min.js','jszip.js'],['xlsx/dist/xlsx.full.min.js','xlsx.js'],['pdfjs-dist/legacy/build/pdf.min.mjs','pdf.js'],['pdfjs-dist/legacy/build/pdf.worker.min.mjs','pdf.worker.js']])fs.copyFileSync(path.join(n,from),path.join(a,to));
