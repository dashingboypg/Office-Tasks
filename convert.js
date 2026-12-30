// Turns files the page cannot open itself into something it can: old Word text, pages through Microsoft Office, and TIFF or HEIC pictures.
const fs=require('fs'),path=require('path'),os=require('os'),{execFile}=require('child_process');
const EXT={word:['doc','docx','rtf','odt'],excel:['xls','xlsx','xlsb','ods'],powerpoint:['ppt','pptx','odp'],image:['tif','heic']};
// Macros are blocked, files open read-only, and a wrong password makes a locked file fail instead of asking.
const PS=`$ErrorActionPreference='Stop';$i=$env:OT_IN;$o=$env:OT_OUT;$a=$null
try{switch($env:OT_KIND){
'word'{try{$a=New-Object -ComObject Word.Application}catch{exit 3};$a.Visible=$false;$a.DisplayAlerts=0;$a.AutomationSecurity=3;$d=$a.Documents.Open($i,$false,$true,$false,'-');$d.ExportAsFixedFormat($o,17);$d.Close(0)}
'excel'{try{$a=New-Object -ComObject Excel.Application}catch{exit 3};$a.Visible=$false;$a.DisplayAlerts=$false;$a.AutomationSecurity=3;$a.AskToUpdateLinks=$false;$d=$a.Workbooks.Open($i,0,$true,5,'-');$d.ExportAsFixedFormat(0,$o);$d.Close($false)}
'powerpoint'{try{$a=New-Object -ComObject PowerPoint.Application}catch{exit 3};$a.AutomationSecurity=3;$d=$a.Presentations.Open($i,-1,0,0);$d.SaveAs($o,32);$d.Close();if($a.Presentations.Count -gt 0){$a=$null}}
'image'{Add-Type -AssemblyName PresentationCore,WindowsBase;$s=[IO.File]::OpenRead($i);$d=[Windows.Media.Imaging.BitmapDecoder]::Create($s,'None','OnLoad');$n=0
foreach($f in $d.Frames){if($n -ge 60){break};$c=New-Object Windows.Media.Imaging.FormatConvertedBitmap($f,[Windows.Media.PixelFormats]::Bgr24,$null,0);$e=New-Object Windows.Media.Imaging.JpegBitmapEncoder;$e.QualityLevel=92;$e.Frames.Add([Windows.Media.Imaging.BitmapFrame]::Create($c));$w=[IO.File]::Create((Join-Path $o ('{0:d3}.jpg' -f $n)));$e.Save($w);$w.Close();$n++};$s.Close()}
}}catch{[Console]::Error.WriteLine($_.Exception.Message);exit 4}finally{if($a){try{$a.Quit()}catch{};[void][Runtime.InteropServices.Marshal]::ReleaseComObject($a)}}`;
async function convert(bytes,ext,kind){
  const buf=Buffer.from(bytes);if(!buf.length||buf.length>3e8)return{code:'size'};
  if(kind==='text'){if(ext!=='doc')return{code:'kind'};try{const d=await new(require('word-extractor'))().extract(buf);return{text:[d.getHeaders?.()||'',d.getBody()||'',d.getFootnotes?.()||''].filter(s=>s.trim()).join('\n').replace(/\t/g,' | ')}}catch{return{code:'fail'}}}
  if(!EXT[kind]?.includes(ext))return{code:'kind'};if(process.platform!=='win32')return{code:'none'};
  const dir=await fs.promises.mkdtemp(path.join(os.tmpdir(),'ot-'));
  try{const file=path.join(dir,'file.'+ext),out=kind==='image'?path.join(dir,'out'):path.join(dir,'pages.pdf');await fs.promises.writeFile(file,buf);if(kind==='image')await fs.promises.mkdir(out);
    const r=await new Promise(y=>execFile(path.join(process.env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe'),['-NoProfile','-NonInteractive','-STA','-EncodedCommand',Buffer.from(PS,'utf16le').toString('base64')],{env:{...process.env,OT_IN:file,OT_OUT:out,OT_KIND:kind},timeout:120000,windowsHide:true,maxBuffer:1e6},(e,_o,err)=>y(e?{code:e.killed?'timeout':e.code===3?'none':'fail',why:String(err).slice(0,300)}:{})));
    if(r.code)return r;const names=kind==='image'?(await fs.promises.readdir(out)).sort().map(n=>path.join(out,n)):[out];return{files:await Promise.all(names.map(n=>fs.promises.readFile(n)))};
  }catch(e){return{code:'fail',why:e.message}}finally{fs.promises.rm(dir,{recursive:true,force:true,maxRetries:3}).catch(()=>{})}
}
module.exports=convert;
