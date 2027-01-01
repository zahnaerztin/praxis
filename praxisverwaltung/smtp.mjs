import { check } from './domain.mjs';
import { mailAddress } from './appointment-mail.mjs';

export async function smtpForEnvironment(env,origin,demo) {
  if (!env.PRAXIS_SMTP_HOST) return undefined;
  check(!demo && new URL(origin).protocol === 'https:','Für den konfigurierten Mailversand ist eine HTTPS-Testinstanz erforderlich.');
  const {default:nodemailer} = await import('nodemailer');
  const implicit = env.PRAXIS_SMTP_MODE === 'tls';
  check(implicit || !env.PRAXIS_SMTP_MODE || env.PRAXIS_SMTP_MODE === 'starttls','Wählen Sie für SMTP tls oder starttls.');
  const from = mailAddress(env.PRAXIS_SMTP_FROM);
  const port = Number(env.PRAXIS_SMTP_PORT || (implicit ? 465 : 587));
  check(from && Number.isInteger(port) && port > 0 && port <= 65535,'SMTP benötigt einen gültigen Absender und Port.');
  const user = env.PRAXIS_SMTP_USER;
  const pass = env.PRAXIS_SMTP_PASSWORD;
  check(Boolean(user) === Boolean(pass),'Hinterlegen Sie SMTP-Anmeldename und Passwort zusammen.');
  const transport = nodemailer.createTransport({
    host:env.PRAXIS_SMTP_HOST,port,secure:implicit,requireTLS:!implicit,
    auth:user ? {user,pass} : undefined,
    connectionTimeout:15000,greetingTimeout:12000,socketTimeout:25000,
    tls:{minVersion:'TLSv1.2'},disableFileAccess:true,disableUrlAccess:true,
  });
  return {send:async message => {
    const result = await transport.sendMail({...message,from});
    if (result.accepted?.length !== 1) throw new Error('SMTP did not accept the recipient');
  }};
}
