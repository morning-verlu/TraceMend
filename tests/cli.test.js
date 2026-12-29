const test=require('node:test'),assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
function run(args,status=0){
  const child=spawnSync(process.execPath,['cli.js',...args.split(' ')],{encoding:'utf8'});
  assert.equal(child.status,status,child.stdout+child.stderr);
  assert.equal(child.stderr,'');
  return JSON.parse(child.stdout);
}
test('CLI distinguishes a match, exhausted search, and invalid requests',()=>{
  const match=run('demo:branch move R4.2 J2.3');
  assert.equal(match.status,'MODEL_MATCH');assert.equal(match.best.cuts[0].id,'tap1');
  assert.deepEqual(match.best.raster.map(x=>[x.stepMil,x.ok]),[[1,true],[0.5,true]]);
  for(const arg of ['demo:loop move R4.2 J2.3 --max=1','demo:locked move R4.2 J2.3 --block=U1.14',
    'demo:branch move R4.2 J2.3 --keep=tap1,main1','demo:branch move R4.2 J2.3 --margin=300']){
    const out=run(arg,2);assert.equal(out.status,'NO_PLAN');assert.equal(out.best,null);
  }
  for(const arg of ['--max=5','--max=2.5','--margin=-1','--margin=name','--keep=TAP1','--block=absent','--unknown=1']){
    const out=run('demo:branch move R4.2 J2.3 '+arg,1);
    assert.equal(out.status,'REFUSED');assert(out.reason);
  }
});
