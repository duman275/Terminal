"""Run with Python, cryptography and Node 22+ from the repository root."""
from pathlib import Path
import base64, hashlib, json, os, subprocess, sys, tempfile
from cryptography.hazmat.primitives.asymmetric.x25519 import X25519PrivateKey
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat
sys.path.insert(0,'scripts')
import risex

def b64(x):
    return base64.b64encode(x).decode()

def fixtures():
    secret=os.urandom(32).hex()
    pub=X25519PrivateKey.from_private_bytes(hashlib.sha256(('quantico-cyra-x|'+secret).encode()).digest()).public_key()
    address='0x'+'a'*40
    row={'address':address,'label':'Deneme'}
    key=hashlib.sha256(('quantico-risex|'+address).encode()).digest()
    tag=hashlib.sha256(('quantico-risex-id|'+address).encode()).hexdigest()[:24]
    iv=os.urandom(12)
    old={'id':tag,'iv':b64(iv),'ct':b64(AESGCM(key).encrypt(iv,json.dumps(row).encode(),None))}
    with tempfile.TemporaryDirectory() as tmp:
        risex.ROOT=tmp
        data=Path(tmp)/'data'
        data.mkdir()
        for name in ['cyra_k','cyra_pub']:
            (data/(name+'.json')).write_text(json.dumps({'pub':b64(pub.public_bytes(Encoding.Raw,PublicFormat.Raw))}))
        risex.OUT=str(data/'risex.json')
        Path(risex.OUT).write_text(json.dumps({'walletsEnc':[old]}))
        migrated=risex.previous_enc()
        Path(risex.OUT).write_text(json.dumps({'walletsEnc':migrated}))
        assert risex.previous_enc()==migrated
        new=risex.seal_wallets([row])[0]
        assert new!=risex.seal_wallets([row])[0]
        assert tag not in json.dumps(migrated) and address not in json.dumps(new)
        (data/'cyra_pub.json').write_text('{"pub":"wrong"}')
        try: risex.seal_wallets([row])
        except ValueError: pass
        else: raise AssertionError('key mismatch')
        return [secret,address,new,migrated[0],old]

def browser_code():
    js=Path('assets/risex.js').read_text()
    return js[js.index('const b64 ='):js.index('let unlockSig')] + """
async ([secret,addr,current,wrapped,old])=>{
  for(const data of [current,wrapped]){
    const [w]=await openWallets(data,secret,[addr]);
    if(w.address!==addr||w.label!=='Deneme')throw Error('round trip');
    if((await openWallets(data,secret,[])).length)throw Error('selection');
    for(const [e,s] of [[data,''],[data,'wrong'],[old,secret],[{...data,ct:(data.ct[0]==='A'?'B':'A')+data.ct.slice(1)},secret]]){
      let rejected=false;
      try{await openWallets(e,s,[addr])}catch{rejected=true}
      if(!rejected)throw Error('unexpected unlock');
    }
  }
  return true;
}"""

if __name__=='__main__':
    code=browser_code().replace('async ([secret','(async ([secret')+')('+json.dumps(fixtures())+')'
    subprocess.run(['node','--input-type=module'],input=code,text=True,check=True)
    print('RISEX WebCrypto OK')
