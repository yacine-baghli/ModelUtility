/* Model Utility: the "Request a pilot" form, sent through Gmail to contact@modelutility.com.
   The site opens a draft unless the form has a data-endpoint for an authorized sender.

   This runs in Google Apps Script, not on the website. To put it in place:
   1. Signed in to the Model Utility Google account, open https://script.google.com and make a new project.
   2. Replace the code in Code.gs with this file, and save.
   3. Deploy > New deployment > type "Web app". Execute as: Me. Who has access: Anyone. Deploy.
   4. Allow it to "send email as you" when Google asks.
   5. Add data-endpoint="https://script.google.com/macros/s/DEPLOYMENT_ID/exec" to the form in index.html,
      using the web app URL from step 3. Leave the mailto action in place for the fallback.
   After changing this code, use Deploy > Manage deployments > edit > new version, so the URL stays the same. */

const TO = 'contact@modelutility.com';
const MAX_PER_HOUR = 40;                       // a ceiling, in case a robot finds the form

function doPost(e) {
  const p = (e && e.parameter) || {};
  if (p._honey || p.website) return reply({ ok: true });  // the hidden field: only robots fill it in
  const line = (v, n) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, n);
  const name = line(p.name, 120), company = line(p.company, 160), email = line(p.email, 200);
  const more = String(p.more || '').trim().slice(0, 5000);
  if (!name || !company || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return reply({ ok: false, error: 'missing' });

  const cache = CacheService.getScriptCache(), sent = Number(cache.get('sent') || 0);
  if (sent >= MAX_PER_HOUR) return reply({ ok: false, error: 'busy' });
  cache.put('sent', String(sent + 1), 3600);

  MailApp.sendEmail({
    to: TO,
    replyTo: email,                            // "Reply" answers the person who asked
    name: 'Model Utility website',
    subject: 'Pilot request: ' + company,
    body: ['Name: ' + name, 'Company: ' + company, 'Work email: ' + email, '', more || '(nothing more)', '', 'Sent from the pilot form on modelutility.com'].join('\n'),
  });
  return reply({ ok: true });
}

function doGet() { return reply({ ok: true, form: 'pilot' }); }   // open the URL in a browser to check it is live

function reply(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
