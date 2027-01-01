import { createCipheriv,createDecipheriv,createHash,randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import { check } from './domain.mjs';

const require = createRequire(import.meta.url);
const period = 30;
const attemptDuration = 10 * 60 * 1000;
const attemptLimit = 6;
const digest = value => createHash('sha256').update(value).digest('hex');

export function createMfa({db,key,required,allowed,audit}) {
  const get = (sql,...args) => db.prepare(sql).get(...args);
  const run = (sql,...args) => db.prepare(sql).run(...args);
  check(!key || /^[0-9a-f]{64}$/i.test(key),'PRAXIS_MFA_KEY muss aus 64 Hexadezimalzeichen bestehen.');
  check(!key || allowed,'Die Zwei-Faktor-Anmeldung benötigt HTTPS oder eine lokale Adresse.');
  check(!required || (key && allowed),'Verpflichtende Zwei-Faktor-Anmeldung benötigt einen Schlüssel und eine geschützte Adresse.');
  const enabled = !!(key && allowed);
  const {Secret,TOTP} = enabled ? require('otpauth') : {};
  const {renderSVG} = enabled ? require('uqr') : {};
  const authenticator = (secret,label) => new TOTP({issuer:'Praxiszimmer',label,secret,period});
  const cryptoKey = enabled ? Buffer.from(key,'hex') : null;
  const aad = (account,purpose) => Buffer.from('praxiszimmer:mfa:v1:' + purpose + ':' + account);
  function seal(secret,account,purpose) {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm',cryptoKey,iv);
    cipher.setAAD(aad(account,purpose));
    const ciphertext = Buffer.concat([cipher.update(secret,'utf8'),cipher.final()]);
    return Buffer.concat([iv,cipher.getAuthTag(),ciphertext]).toString('base64url');
  }
  function unseal(envelope,account,purpose) {
    try {
      const bytes = Buffer.from(envelope,'base64url');
      const cipher = createDecipheriv('aes-256-gcm',cryptoKey,bytes.subarray(0,12));
      cipher.setAAD(aad(account,purpose));
      cipher.setAuthTag(bytes.subarray(12,28));
      return Buffer.concat([cipher.update(bytes.subarray(28)),cipher.final()]).toString('utf8');
    } catch { throw new Error('Zwei-Faktor-Schlüssel stimmt nicht mit der Datenbank überein.'); }
  }
  const firstDevice = get('SELECT account,secret FROM mfa_devices LIMIT 1');
  if (firstDevice) {
    check(enabled,'Für diese Datenbank ist der bisherige Zwei-Faktor-Schlüssel und eine geschützte Adresse erforderlich.');
    unseal(firstDevice.secret,firstDevice.account,'device');
  }
  const active = id => !!get('SELECT 1 FROM mfa_devices WHERE account=?',id);
  const inRecovery = token => !!token && !!get('SELECT 1 FROM mfa_recovery_sessions WHERE token=?',token);
  const begin = (account,session) => {
    const secret = new Secret({size:20});
    const expires = Date.now() + attemptDuration;
    const totp = authenticator(secret,account.login);
    run(`INSERT INTO mfa_enrollments VALUES (?,?,?,?) ON CONFLICT(account) DO UPDATE SET
      session=excluded.session,secret=excluded.secret,expires=excluded.expires`,
      account.id,session,seal(secret.base32,account.id,'enrollment'),expires);
    return {key:secret.base32,qr:renderSVG(totp.toString(),{border:4}),expires};
  };
  function attempt(account,action,verify) {
    const now = Date.now();
    const bucket = get('SELECT failures,expires FROM mfa_attempts WHERE account=? AND expires>?',account,now);
    if (bucket?.failures >= attemptLimit) return {status:429};
    const result = verify(now);
    if (result) {
      run('DELETE FROM mfa_attempts WHERE account=?',account);
      audit(account,action,account);
      return {status:200,...result};
    }
    run(`INSERT INTO mfa_attempts VALUES (?,?,?) ON CONFLICT(account) DO UPDATE SET
      failures=excluded.failures,expires=excluded.expires`,account,(bucket?.failures || 0)+1,bucket?.expires || now+attemptDuration);
    audit(account,'mfa.reject',account);
    return {status:401};
  }
  function timeStep(token,secret,now) {
    if (!/^\d{6}$/.test(token)) return null;
    const skew = authenticator(Secret.fromBase32(secret),'').validate({token,timestamp:now,window:1});
    return skew === null ? null : Math.floor(now/(period*1000)) + skew;
  }
  const confirm = (account,session,token) => {
    const pending = get('SELECT secret FROM mfa_enrollments WHERE account=? AND session=? AND expires>?',account,session,Date.now());
    check(pending,'Beginnen Sie die Einrichtung erneut. Der Einrichtungsschlüssel ist abgelaufen oder wurde ersetzt.',409);
    return attempt(account,'mfa.bind',now => {
      const secret = unseal(pending.secret,account,'enrollment');
      const step = timeStep(token,secret,now);
      if (step === null) return null;
      run(`INSERT INTO mfa_devices VALUES (?,?,?) ON CONFLICT(account) DO UPDATE SET
        secret=excluded.secret,last_step=excluded.last_step`,account,seal(secret,account,'device'),step);
      run('DELETE FROM mfa_enrollments WHERE account=?',account);
      run('DELETE FROM mfa_recovery_codes WHERE account=?',account);
      const codes = Array.from({length:8},() => randomBytes(16).toString('hex').match(/.{8}/g).join('-'));
      for (const code of codes) run('INSERT INTO mfa_recovery_codes VALUES (?,?)',account,digest(code.replaceAll('-','')));
      return {codes};
    });
  };
  const verify = (account,token,allowRecovery) => attempt(account,'mfa.verify',now => {
    const device = get('SELECT * FROM mfa_devices WHERE account=?',account);
    if (!device) return null;
    const code = token.toLowerCase().replaceAll('-','');
    if (allowRecovery && /^[0-9a-f]{32}$/.test(code)) {
      const used = run('DELETE FROM mfa_recovery_codes WHERE account=? AND digest=?',account,digest(code));
      return used.changes ? {recovered:true} : null;
    }
    const step = timeStep(token,unseal(device.secret,account,'device'),now);
    if (step === null || step <= device.last_step) return null;
    const updated = run('UPDATE mfa_devices SET last_step=? WHERE account=? AND last_step<?',step,account,step);
    return updated.changes ? {} : null;
  });
  return {enabled,required,active,inRecovery,begin,confirm,verify};
}
