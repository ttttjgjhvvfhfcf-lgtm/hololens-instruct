// Test für zugang.mjs in einem Wegwerf-Ordner (kopiert nur das öffentliche Gerüst).  Aufruf: node lernseiten/zugang/test-cli.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const HIER = path.dirname(fileURLToPath(import.meta.url));
const PUB = path.resolve(HIER, '..');
let n = 0, fehl = 0;
const ok = (b, name) => { n++; if (!b) { fehl++; console.log('✗', name); } else console.log('✓', name); };

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'zugang-test-'));
const L = path.join(tmp, 'lernseiten');
fs.mkdirSync(path.join(L, 'zugang'), { recursive: true });
fs.mkdirSync(path.join(L, 'shared'), { recursive: true });
fs.copyFileSync(path.join(HIER, 'zugang.mjs'), path.join(L, 'zugang', 'zugang.mjs'));
fs.copyFileSync(path.join(PUB, 'shared', 'zugang-kern.js'), path.join(L, 'shared', 'zugang-kern.js'));
const cli = path.join(L, 'zugang', 'zugang.mjs');
const run = (args, env = {}) => spawnSync('node', [cli, ...args], { encoding: 'utf8', env: { PATH: process.env.PATH, ...env } });

// Klartext-Baum wie im echten Portal
const schreibe = (p, t) => { const f = path.join(L, 'klar', p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); };
schreibe('.gitignore', '*\n!.gitignore\n');
schreibe('index.html', '<!DOCTYPE html><title>Lernportal Startseite</title><h1>Geheimes Portal</h1>');
schreibe('faecher/aee/drehstrom.html', '<title>Drehstrom Einheit 1</title><p>Sternschaltung äöü</p>');
schreibe('faecher/aee/bilder/bild.png', Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 1, 2, 3, 255]));
schreibe('shared/hub.js', 'console.log("hub")');
schreibe('shared/icons/lernportal.svg', '<svg xmlns="http://www.w3.org/2000/svg"/>');
schreibe('tools/__pycache__/x.pyc', 'junk');
schreibe('tools/seiten.py', 'print("Seiteninhalt")');

// init
let r = run(['init', '--domain', 'lbs4.salzburg.at']);
ok(r.status === 0, 'init läuft');
const pw = /Passwort: (\S+)/.exec(r.stdout)?.[1], wk = /Wiederherstellungsschlüssel: (\S+)/.exec(r.stdout)?.[1];
ok(/^[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}$/.test(pw || ''), 'erzeugtes Passwort hat das Format xxxx-xxxx-xxxx');
ok(wk && wk.length === 43, 'Wiederherstellungsschlüssel (32 Byte, base64url)');
const konf = JSON.parse(fs.readFileSync(path.join(L, 'shared', 'zugang.json'), 'utf8'));
ok(konf.domains[0] === 'lbs4.salzburg.at' && konf.huelle.k && !('basis' in konf), 'zugang.json enthält Domain und Hülle, keinen festen Pfad');
ok(!JSON.stringify(konf).includes(pw) && !JSON.stringify(konf).includes(wk), 'zugang.json enthält kein Geheimnis im Klartext');
ok(run(['init']).status !== 0, 'zweites init wird verweigert');

// einpacken
const env = { LERNPORTAL_PASSWORT: pw };
ok(run(['einpacken']).status !== 0, 'ohne Passwort wird nicht eingepackt');
ok(run(['einpacken'], { LERNPORTAL_PASSWORT: 'falsch-falsch-falsch' }).status !== 0, 'mit falschem Passwort wird nicht eingepackt');
r = run(['einpacken'], env);
ok(r.status === 0 && /eingepackt: 5 Dateien/.test(r.stdout), 'einpacken: 5 Dateien (ohne Symbole, .gitignore, __pycache__)');
const blobs = fs.readdirSync(path.join(L, 'inhalt'));
ok(blobs.length === 6 && blobs.every((f) => /^[0-9a-f]{32}\.enc$/.test(f)), '5 Dateien + Dateiliste liegen verschlüsselt in inhalt/');
const alles = blobs.map((f) => fs.readFileSync(path.join(L, 'inhalt', f)).toString('latin1')).join('');
ok(!/Geheimes|Drehstrom|Sternschaltung|Seiteninhalt|hub/.test(alles), 'kein Klartext in inhalt/');
ok(fs.existsSync(path.join(L, 'shared', 'icons', 'lernportal.svg')), 'Symbole werden öffentlich gespiegelt');
const f404 = fs.readFileSync(path.join(L, '404.html'), 'utf8');
ok(f404.includes('shared/zugang.json') && f404.includes('?weiter=') && !f404.includes('/hololens-instruct/'), '404.html sucht die Anmeldeseite selbst (kein fester Pfad)');
ok(fs.existsSync(path.join(L, '.nojekyll')), '.nojekyll vorhanden');

// idempotent
const vorher = blobs.map((f) => fs.readFileSync(path.join(L, 'inhalt', f)).toString('base64')).join();
r = run(['einpacken'], env);
ok(/0 neu oder geändert, 0 entfernt/.test(r.stdout), 'zweites einpacken ändert nichts');
ok(fs.readdirSync(path.join(L, 'inhalt')).map((f) => fs.readFileSync(path.join(L, 'inhalt', f)).toString('base64')).join() === vorher, 'Ausgabe ist byte-gleich');

// aenderungen: Unterschied zwischen klar/ und dem verschlüsselten Bestand
r = run(['aenderungen'], env);
ok(r.status === 0 && /stimmen überein/.test(r.stdout), 'aenderungen: nach dem Einpacken keine Unterschiede');
ok(JSON.stringify(JSON.parse(run(['aenderungen', '--json'], env).stdout)) === '{"neu":[],"geaendert":[],"entfernt":[]}', 'aenderungen --json: leere Listen');
ok(run(['aenderungen']).status !== 0, 'aenderungen braucht das Passwort');
schreibe('faecher/aee/drehstrom.html', '<title>Drehstrom Einheit 1</title><p>Sternschaltung geändert</p>');
schreibe('faecher/aee/neu.html', '<title>Neue Seite</title>');
schreibe('tools/__pycache__/y.pyc', 'bleibt unbeachtet');
fs.rmSync(path.join(L, 'klar', 'shared', 'hub.js'));
const aend = JSON.parse(run(['aenderungen', '--json'], env).stdout);
ok(JSON.stringify(aend) === '{"neu":["faecher/aee/neu.html"],"geaendert":["faecher/aee/drehstrom.html"],"entfernt":["shared/hub.js"]}', 'aenderungen --json: neu, geändert und entfernt (ohne __pycache__)');
ok(/neu \(1\):\n  faecher\/aee\/neu\.html/.test(run(['aenderungen'], env).stdout), 'aenderungen: lesbare Ausgabe');
// zurücksetzen, damit die folgenden Prüfungen vom bekannten Stand ausgehen
schreibe('faecher/aee/drehstrom.html', '<title>Drehstrom Einheit 1</title><p>Sternschaltung äöü</p>');
fs.rmSync(path.join(L, 'klar', 'faecher', 'aee', 'neu.html'));
schreibe('shared/hub.js', 'console.log("hub")');
ok(/stimmen überein/.test(run(['aenderungen'], env).stdout), 'aenderungen: nach dem Zurücksetzen wieder gleich');

// Export für ein neues Repository
const neu = path.join(tmp, 'neues-repo');
ok(run(['export']).status !== 0, 'export ohne Zielordner wird verweigert');
r = run(['export', neu]);
ok(r.status === 0 && /exportiert/.test(r.stdout), 'export läuft');
ok(run(['export', neu]).status !== 0, 'export in einen nicht leeren Ordner wird verweigert');
const rel = (d) => fs.readdirSync(d, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => path.relative(d, path.join(e.parentPath, e.name)).split(path.sep).join('/')).sort();
const exp = rel(neu);
ok(exp.filter((f) => f.startsWith('inhalt/')).length === 6 && exp.includes('404.html') && exp.includes('.nojekyll') && exp.includes('README.md') && exp.includes('shared/zugang.json') && exp.includes('zugang/zugang.mjs') && exp.includes('klar/.gitignore'), 'Export enthält Bestand, Anmeldedaten, Werkzeug und Hinweise');
ok(!exp.some((f) => f.startsWith('klar/') && f !== 'klar/.gitignore') && !exp.some((f) => /index\.html$/.test(f) && f !== 'index.html'), 'Export enthält keinen Klartext');
ok(fs.readFileSync(path.join(neu, 'shared', 'zugang.json'), 'utf8') === fs.readFileSync(path.join(L, 'shared', 'zugang.json'), 'utf8'), 'Export hat dieselben Anmeldedaten');
ok(/node zugang\/zugang\.mjs auspacken/.test(fs.readFileSync(path.join(neu, 'README.md'), 'utf8')), 'Export-README nennt die Befehle für den Hauptordner');
fs.copyFileSync(cli, path.join(neu, 'zugang', 'zugang.mjs'));
const runNeu = (args, e = env) => spawnSync('node', [path.join(neu, 'zugang', 'zugang.mjs'), ...args], { encoding: 'utf8', env: { PATH: process.env.PATH, ...e } });
ok(runNeu(['pruefe']).status === 0, 'pruefe im Export ist in Ordnung');
r = runNeu(['auspacken']);
ok(r.status === 0 && /ausgepackt: 5 Dateien/.test(r.stdout), 'der Export lässt sich mit dem Passwort auspacken');
ok(['index.html', 'faecher/aee/drehstrom.html', 'shared/hub.js', 'tools/seiten.py', 'faecher/aee/bilder/bild.png'].every((f) => fs.readFileSync(path.join(neu, 'klar', f)).equals(fs.readFileSync(path.join(L, 'klar', f)))), 'ausgepackter Export ist byte-gleich zum Original');

// prüfen
ok(run(['pruefe'], env).status === 0, 'pruefe ist in Ordnung');
ok(run(['pruefe'], { LERNPORTAL_SCHLUESSEL: wk }).status === 0, 'Wiederherstellungsschlüssel funktioniert statt Passwort');
schreibe('index.html', '<!DOCTYPE html><title>Lernportal Startseite</title><h1>Geändert</h1>');
r = run(['pruefe'], env);
ok(r.status !== 0 && /unterscheiden sich: index.html/.test(r.stderr), 'pruefe erkennt vergessenes Einpacken');
run(['einpacken'], env);
fs.writeFileSync(path.join(L, 'versehen.html'), '<h1>Klartext</h1>');
r = run(['pruefe'], env);
ok(r.status !== 0 && /nicht erlaubt im öffentlichen Ordner: versehen.html/.test(r.stderr), 'pruefe erkennt Klartext im öffentlichen Ordner');
fs.unlinkSync(path.join(L, 'versehen.html'));
fs.writeFileSync(path.join(L, 'README.md'), `Das Passwort ist ${pw}`);
r = run(['pruefe'], env);
ok(r.status !== 0 && /Geheimnis steht in README.md/.test(r.stderr), 'pruefe erkennt ein Passwort im Öffentlichen');
fs.unlinkSync(path.join(L, 'README.md'));
fs.writeFileSync(path.join(L, 'index.html'), '<title>Drehstrom Einheit 1</title>');
r = run(['pruefe'], env);
ok(r.status !== 0 && /Seitentitel/.test(r.stderr), 'pruefe erkennt einen Seitentitel im Klartext');
fs.unlinkSync(path.join(L, 'index.html'));
ok(run(['pruefe'], env).status === 0, 'nach dem Aufräumen wieder in Ordnung');

// entferntes Quell-File verschwindet aus inhalt/
fs.unlinkSync(path.join(L, 'klar', 'faecher', 'aee', 'bilder', 'bild.png'));
r = run(['einpacken'], env);
ok(/1 entfernt/.test(r.stdout) && fs.readdirSync(path.join(L, 'inhalt')).length === 5, 'gelöschte Datei wird aus inhalt/ entfernt');

// auspacken in leeren Klartext-Baum
const sicher = path.join(tmp, 'klar-alt');
fs.renameSync(path.join(L, 'klar'), sicher);
fs.mkdirSync(path.join(L, 'klar'));
r = run(['auspacken'], env);
ok(r.status === 0 && /ausgepackt: 4 Dateien/.test(r.stdout), 'auspacken: 4 Dateien');
const gleichBaum = (rel) => fs.readFileSync(path.join(L, 'klar', rel)).equals(fs.readFileSync(path.join(sicher, rel)));
ok(['index.html', 'faecher/aee/drehstrom.html', 'shared/hub.js', 'tools/seiten.py'].every(gleichBaum), 'ausgepackte Dateien sind byte-gleich');
ok(run(['auspacken'], env).status !== 0 && run(['auspacken', '--ueberschreiben'], env).status === 0, 'auspacken überschreibt nur mit --ueberschreiben');

// Passwortwechsel = neuer Schlüssel
const alteNamen = fs.readdirSync(path.join(L, 'inhalt')).sort().join();
r = run(['passwort'], env);
const pw2 = /Neues Passwort: (\S+)/.exec(r.stdout)?.[1];
ok(r.status === 0 && pw2 && pw2 !== pw, 'passwort erzeugt ein neues Passwort');
ok(fs.readdirSync(path.join(L, 'inhalt')).sort().join() !== alteNamen, 'alle Dateien sind neu verschlüsselt (neue Namen)');
ok(run(['pruefe'], env).status !== 0, 'altes Passwort geht nicht mehr');
ok(run(['pruefe'], { LERNPORTAL_PASSWORT: pw2 }).status === 0, 'neues Passwort geht');

// Begleitdatei (gzip) für große Textdateien, Liste KOMPRIMIERT: derselbe Eintrag in zugang.mjs und sw.js
{
  const env2 = { LERNPORTAL_PASSWORT: pw2 };
  const liste = (t) => /KOMPRIMIERT\s*=\s*\[([^\]]*)\]/.exec(t)?.[1].replace(/\s/g, '');
  ok(liste(fs.readFileSync(path.join(PUB, 'sw.js'), 'utf8')) === liste(fs.readFileSync(path.join(L, 'zugang', 'zugang.mjs'), 'utf8')) && /daten\.js/.test(liste(fs.readFileSync(path.join(PUB, 'sw.js'), 'utf8'))),
    'KOMPRIMIERT in sw.js und zugang.mjs nennt dieselben Dateien (shared/daten.js)');
  const { gunzipSync, gzipSync } = await import('node:zlib');
  const Kern = (await import(path.join(L, 'shared', 'zugang-kern.js'))).default;
  const K2 = await (async () => { const k = JSON.parse(fs.readFileSync(path.join(L, 'shared', 'zugang.json'), 'utf8')); return Kern.huelleOeffnen(pw2, k.huelle); })();
  const S2 = await Kern.schluessel(K2);
  const gzPfad = async () => path.join(L, 'inhalt', (await S2.dateiname('shared/daten.js.gz')) + '.enc');
  const text1 = 'window.LERN={"sektionen":[' + Array.from({ length: 4000 }, (_, i) => `{"h":"Überschrift ${i}","t":"Text mit Umlauten äöüß und Zahlen ${i * 7} ${'Wort '.repeat(i % 9)}"}`).join(',') + ']};\n';
  schreibe('shared/daten.js', text1);
  const vorDaten = fs.readdirSync(path.join(L, 'inhalt')).length;
  r = run(['einpacken'], env2);
  ok(r.status === 0 && fs.readdirSync(path.join(L, 'inhalt')).length === vorDaten + 2, 'einpacken: daten.js und ihre Begleitdatei liegen in inhalt/ (zwei neue Dateien)');
  ok(fs.existsSync(await gzPfad()), 'die Begleitdatei liegt unter dem Namen von shared/daten.js.gz');
  const lies = async () => gunzipSync(Buffer.from(await S2.entschluesseln('shared/daten.js.gz', fs.readFileSync(await gzPfad())))).toString('utf8');
  ok(await lies() === text1, 'entschlüsselt und entpackt ergibt die Begleitdatei genau shared/daten.js');
  ok(fs.statSync(await gzPfad()).size < text1.length / 3, `die Begleitdatei ist deutlich kleiner (${fs.statSync(await gzPfad()).size} statt ${text1.length} Byte)`);
  const verz = JSON.parse(Buffer.from(await S2.entschluesseln('.verzeichnis', fs.readFileSync(path.join(L, 'inhalt', (await S2.dateiname('.verzeichnis')) + '.enc')))).toString('utf8'));
  ok(verz.dateien.includes('shared/daten.js') && !verz.dateien.some((d) => /\.gz$/.test(d)), 'die Dateiliste nennt daten.js, aber nicht die Begleitdatei');
  ok(run(['pruefe'], env2).status === 0, 'pruefe ist mit Begleitdatei in Ordnung');
  ok(/stimmen überein/.test(run(['aenderungen'], env2).stdout), 'aenderungen kennt die Begleitdatei nicht (nichts zu packen)');
  r = run(['einpacken'], env2);
  ok(/0 neu oder geändert, 0 entfernt/.test(r.stdout), 'zweites einpacken ändert auch die Begleitdatei nicht');
  // Eine vorhandene Begleitdatei, die zum Inhalt passt, bleibt (auch wenn eine andere zlib-Version sie anders packen würde)
  const andersGepackt = await S2.verschluesseln('shared/daten.js.gz', gzipSync(Buffer.from(text1), { level: 1 }));
  fs.writeFileSync(await gzPfad(), andersGepackt);
  r = run(['einpacken'], env2);
  ok(/0 neu oder geändert/.test(r.stdout) && Buffer.compare(fs.readFileSync(await gzPfad()), andersGepackt) === 0, 'passende Begleitdatei bleibt unverändert (keine neuen Megabyte im Git-Verlauf)');
  // Fehlt sie oder gehört sie zu altem Inhalt, meldet pruefe es, und einpacken stellt sie wieder her
  fs.writeFileSync(await gzPfad(), await S2.verschluesseln('shared/daten.js.gz', gzipSync(Buffer.from('alter Inhalt'))));
  r = run(['pruefe'], env2);
  ok(r.status !== 0 && /Begleitdatei shared\/daten\.js\.gz entpackt nicht/.test(r.stderr), 'pruefe erkennt eine Begleitdatei mit altem Inhalt');
  r = run(['einpacken'], env2);
  ok(/1 neu oder geändert/.test(r.stdout) && await lies() === text1 && run(['pruefe'], env2).status === 0, 'einpacken ersetzt die veraltete Begleitdatei');
  fs.unlinkSync(await gzPfad());
  r = run(['pruefe'], env2);
  ok(r.status !== 0 && /Begleitdatei fehlt in inhalt\/: shared\/daten\.js\.gz/.test(r.stderr), 'pruefe erkennt eine fehlende Begleitdatei');
  run(['einpacken'], env2);
  ok(run(['pruefe'], env2).status === 0 && await lies() === text1, 'einpacken legt die fehlende Begleitdatei wieder an');
  // Geänderte daten.js: neue Begleitdatei; gelöschte daten.js: beide weg
  const text2 = text1.replace('Überschrift 5"', 'Überschrift fünf"');
  schreibe('shared/daten.js', text2);
  r = run(['einpacken'], env2);
  ok(/2 neu oder geändert/.test(r.stdout) && await lies() === text2, 'geänderte daten.js: auch die Begleitdatei wird erneuert');
  fs.unlinkSync(path.join(L, 'klar', 'shared', 'daten.js'));
  r = run(['einpacken'], env2);
  ok(/2 entfernt/.test(r.stdout) && fs.readdirSync(path.join(L, 'inhalt')).length === vorDaten && run(['pruefe'], env2).status === 0, 'ohne daten.js verschwindet auch die Begleitdatei');
  // Der Export enthält die Begleitdatei (sie ist öffentlicher Chiffretext wie alles in inhalt/)
  schreibe('shared/daten.js', text1);
  run(['einpacken'], env2);
  const neu2 = path.join(tmp, 'neues-repo-2');
  run(['export', neu2]);
  ok(fs.existsSync(path.join(neu2, 'inhalt', path.basename(await gzPfad()))), 'der Export enthält die Begleitdatei');
}

fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\n${n - fehl}/${n} Prüfungen bestanden`);
process.exit(fehl ? 1 : 0);
