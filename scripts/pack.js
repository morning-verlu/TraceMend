'use strict';
// Emit a self-contained HTML file using only our own source and fixtures.
const fs=require('node:fs');
const read=f=>fs.readFileSync(f,'utf8');
const html=read('index.html')
  .replace('<link rel="stylesheet" href="src/style.css">',()=>'<style>'+read('src/style.css')+'</style>')
  .replace(/<script src="([\w./]+)"><\/script>/g,(_,file)=>'<script>\n'+read(file)+'\n</script>');
fs.mkdirSync('local',{recursive:true});
fs.writeFileSync('local/TraceMend.html',html);
