import {execFileSync} from 'node:child_process';
const registry = 'https://registry.npmjs.org/';
const repository = 'git+https://github.com/danakm564-collab/kei-github.git';
const publisher = 'danakm';

export function verifyMetadata(pkg, data) {
  const user = typeof data._npmUser === 'string'
    ? data._npmUser.split(' ')[0] : data._npmUser?.name;
  if (pkg.name !== 'kei-github' || data.name !== pkg.name || data.version !== pkg.version ||
      data.repository?.url !== repository || pkg.repository?.url !== repository ||
      user !== publisher || !/^sha512-[A-Za-z0-9+/]{86}==$/.test(data.dist?.integrity ?? '') ||
      data.dist?.tarball !== registry+'kei-github/-/kei-github-'+pkg.version+'.tgz') {
    throw Error('npm identity mismatch. Installation stopped.');
  }
  return {registry, publisher, repository, version:pkg.version, metadataVerified:true, integrity:data.dist.integrity};
}

export function verifyRegistry(pkg) {
  const args=['view','kei-github@'+pkg.version,'--json','--registry='+registry,'--prefer-online','--fetch-retries=0'];
  let data;
  try {
    const cli=process.env.npm_execpath;
    const result=execFileSync(cli ? process.execPath : 'npm',cli ? [cli,...args] : args,
      {encoding:'utf8',timeout:30000,stdio:['ignore','pipe','ignore']});
    data=JSON.parse(result);
  } catch {
    throw Error('Cannot verify npm registry metadata. Check network and npm access.');
  }
  return verifyMetadata(pkg,data);
}

export function connection(run=execFileSync) {
  const status={chatgpt:'unverified', githubCLI:'unverified',
    next:'ChatGPT: cek koneksi GitHub melalui profil. Jika belum terhubung, gunakan Hubungkan di halaman GitHub, lalu verifikasi ulang.',
    github:'https://chatgpt.com/plugins/plugin_connector_1p_1a69035c238881919c4190932b2df699'};
  try {
    const login=run('gh',['api','--hostname','github.com','--method','GET','user','--jq','.login'],
      {timeout:10000,stdio:['ignore','pipe','ignore'],encoding:'utf8',env:{...process.env,GH_PROMPT_DISABLED:'1'}}).trim();
    if (/^[a-zA-Z0-9-]+$/.test(login)) Object.assign(status,{githubCLI:'verified',login});
  } catch(e) { if(e.code==='ENOENT') status.githubCLI='unavailable'; }
  return status;
}
