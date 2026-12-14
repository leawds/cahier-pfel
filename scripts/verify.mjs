import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdirSync, mkdtempSync } from "node:fs";
import { resolve, join } from "node:path";
import { chromium } from "playwright";

const port = Number(process.env.PFEL_TEST_PORT || 3073);
const base = "http://127.0.0.1:" + port;
const results = resolve(process.env.PFEL_TEST_OUTPUT || "test-results");
mkdirSync(results,{recursive:true});
const data = mkdtempSync(join(results,"data-"));
const secret = randomBytes(32).toString("hex");
const env = {...process.env, BETTER_AUTH_URL:base,BETTER_AUTH_SECRET:secret, PFEL_DATA_DIR:data, NEXT_TELEMETRY_DISABLED:"1", PFEL_DEMO_PASSWORD:"CahierDemo26!"};
const seeded = spawnSync(process.execPath,["scripts/seed.mjs"],{env,stdio:"inherit"});
assert.equal(seeded.status,0,"La base de tests doit être prête.");
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next","start","--hostname","127.0.0.1","--port",String(port)], {env,stdio:"inherit"});
let browser;
const suffix=Date.now().toString(36);
const email="recette-"+suffix+"@pfel.test";
const password=env.PFEL_DEMO_PASSWORD;
const testCourse="Cours de recette "+suffix;
const newTeacher="prof-recette-"+suffix+"@pfel.test";
const errors=[];
const long=20000;
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function ready() {
  for(let i=0;i<100;i++){
    if(server.exitCode!==null) throw new Error("Lance npm run build avant npm run test:e2e.");
    try { if((await fetch(base)).ok) return; } catch {}
    await pause(300);
  }
  throw new Error("Le serveur de recette ne répond pas.");
}
async function visible(locator) {await locator.waitFor({state:"visible",timeout:long});}
async function checkText(page,text) {await visible(page.getByText(text,{exact:true}).first());}
async function visit(p,path) {const r=await p.goto(base+path);assert.equal(r?.status(),200,path);}
async function login(p,who,destination) {
  await visit(p,"/connexion");
  await p.getByLabel("Adresse e-mail").fill(who);
  await p.getByLabel("Mot de passe",{exact:true}).fill(password);
  const button=p.getByRole("button",{name:"Se connecter",exact:true});
  const attempt=async()=>{
    const response=p.waitForResponse(r=>r.url()===base+"/api/auth/sign-in/email" && r.request().method()==="POST",{timeout:long});
    await button.click();
    return response;
  };
  let result=await attempt();
  if(result.status()===429) {
    const retry=Number(result.headers()["retry-after"] || result.headers()["x-retry-after"] || 10);
    await pause(Math.max(1,Number.isFinite(retry)?retry:10)*1000+300);
    result=await attempt();
  }
  assert.equal(result.status(),200,"Échec de la connexion de "+who);
  await p.waitForURL(base+destination,{timeout:long});
}
async function shot(p,name) {
  if(process.env.PFEL_TEST_SCREENSHOTS==="1") await p.screenshot({path:join(results,name+".png"),fullPage:true,animations:"disabled"});
}
async function overflow(p,name) {assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true,"Débordement : "+name);}
const pdfId="cf000000-0000-4000-8000-000000000121";
const previewPdf="/api/media/"+pdfId;
try {
  await ready();
  browser=await chromium.launch(process.env.PFEL_TEST_BROWSER ? {executablePath:process.env.PFEL_TEST_BROWSER} : {});
  const mk=async(options={})=>{
    const context=await browser.newContext({viewport:{width:1440,height:980},...options});
    const page=await context.newPage();
    page.on("pageerror",error=>errors.push(error.message));
    return page;
  };
  const guest=await mk();
  await visit(guest,"/");
  await visible(guest.getByRole("heading",{name:"Les cours, à portée de page."}));
  assert.equal(await guest.locator(".hero-media img").evaluate(e=>e.decode().then(()=>e.naturalWidth>0)),true);
  await overflow(guest,"accueil");
  await shot(guest,"01-accueil");
  await guest.getByRole("link",{name:"Explorer les cours"}).click();
  await guest.getByRole("textbox",{name:"Rechercher un cours"}).fill("statistiques");
  await guest.getByRole("button",{name:"Rechercher"}).click();
  await checkText(guest,"Les bases de l’analyse de données");
  assert.equal(await guest.getByRole("heading",{name:"Organiser un projet d’équipe"}).count(),0);
  assert.equal((await guest.request.get(base+previewPdf)).status(),404,"Un PDF privé ne fuit pas au visiteur.");
  console.log("OK catalogue et contrôle des fichiers publics");

  const prof=await mk();
  await login(prof,"prof@pfel.test","/enseignant");
  await shot(prof,"02-enseignant");
  await prof.getByRole("link",{name:"Créer un cours",exact:true}).click();
  await prof.getByLabel("Titre du cours").fill(testCourse);
  await prof.getByLabel("Discipline").fill("Recette PFEL");
  await prof.getByLabel("Description",{exact:true}).fill("Un cours créé lors de la validation du parcours de publication.");
  await prof.getByRole("button",{name:"Créer le brouillon"}).click();
  await prof.waitForURL(/\/enseignant\/cours\/[0-9a-f-]{36}$/,{timeout:long});
  const teacherPath=new URL(prof.url()).pathname;
  await prof.getByRole("button",{name:"Publier le cours"}).click();
  await checkText(prof,"Ajoute au moins une ressource avant de publier.");
  await prof.getByText("Ajouter un chapitre",{exact:true}).click();
  await prof.getByLabel("Titre du chapitre").fill("Médias et pratique");
  await prof.getByRole("button",{name:"Ajouter le chapitre",exact:true}).click();
  await visible(prof.getByRole("heading",{name:"Médias et pratique"}));
  await prof.getByText("Ajouter une ressource",{exact:true}).click();
  const upload=prof.locator(".upload-form");
  async function add(kind,title,body) {
    await upload.getByLabel("Titre de la ressource").fill(title);
    await upload.getByLabel("Format").selectOption(kind);
    if(kind==="PDF"||kind==="VIDEO") await upload.locator('input[type="file"]').setInputFiles(body);
    else await upload.getByLabel(kind==="TEXT"?"Contenu":"Lien de la vidéo YouTube").fill(body);
    const wait=prof.waitForResponse(r=>r.url().endsWith("/api/ressources")&&r.request().method()==="POST",{timeout:long});
    await upload.getByRole("button",{name:"Enregistrer la ressource"}).click();
    const response=await wait;
    assert.equal(response.status(),201,await response.text());
    await visible(prof.locator(".resource-detail").getByText(title,{exact:false}));
  }
  await add("TEXT","Texte de recette","Une introduction échangée entre un professeur et son étudiant.");
  await add("PDF","Support PDF de recette",resolve("scripts/demo/fiche-sql.pdf"));
  await add("VIDEO","Vidéo personnelle de recette",resolve("scripts/demo/introduction-sql.mp4"));
  await add("YOUTUBE","Vidéo externe de recette","https://youtu.be/aqz-KE-bpKQ?t=15");
  await prof.getByRole("button",{name:"Publier le cours"}).click();
  const live=prof.getByRole("link",{name:"Voir dans le catalogue"});
  await visible(live);
  const coursePath=await live.getAttribute("href");
  assert.ok(coursePath?.startsWith("/catalogue/"));
  const slug=coursePath.split("/").at(-1);
  console.log("OK brouillon, chapitre, quatre formats de ressource et publication");

  const other=await mk();
  await login(other,"prof2@pfel.test","/enseignant");
  assert.equal((await other.request.get(base+teacherPath)).status(),404,"Un prof ne peut pas ouvrir l’éditeur d’un collègue.");
  assert.equal((await other.request.get(base+previewPdf)).status(),404,"Un prof ne lit pas les médias d’un autre cours.");

  const student=await mk();
  await visit(student,"/inscription");
  await student.getByLabel("Nom complet").fill("Lina Recette");
  await student.getByLabel("Adresse e-mail").fill(email);
  await student.getByLabel(/Mot de passe/).fill(password);
  await student.getByRole("button",{name:"Créer mon compte"}).click();
  await student.waitForURL(base+"/etudiant",{timeout:long});
  assert.equal((await student.request.get(base+"/admin")).status(),404,"Le compte public reste étudiant.");
  await visit(student,coursePath);
  await student.getByRole("button",{name:"Demander l’inscription"}).click();
  await checkText(student,"En attente");
  const learn="/etudiant/cours/"+slug;
  assert.equal((await student.request.get(base+learn)).status(),404,"Une demande en attente ne donne pas accès.");
  await visit(prof,"/enseignant/inscriptions");
  const row=prof.getByRole("row").filter({hasText:email});
  await row.getByRole("button",{name:"Refuser",exact:true}).click();
  await visible(row.getByText("Refusée",{exact:true}));
  await visit(student,coursePath);
  await student.getByRole("button",{name:"Demander à nouveau"}).click();
  await checkText(student,"En attente");
  await prof.reload();
  await row.getByRole("button",{name:"Accepter",exact:true}).click();
  await visible(row.getByText("Acceptée",{exact:true}));
  await visit(student,learn);
  await checkText(student,"Une introduction échangée entre un professeur et son étudiant.");
  await student.getByRole("button",{name:"Marquer comme terminée"}).click();
  await checkText(student,"1 / 4 ressources terminées");
  await student.getByRole("link",{name:"Vidéo personnelle de recette"}).click();
  await visible(student.locator("video"));
  const movieSrc=await student.locator("video").getAttribute("src");
  const partial=await student.request.get(base+movieSrc,{headers:{"Range":"bytes=0-7"}});
  assert.equal(partial.status(),206);
  assert.equal((await partial.body()).subarray(4,8).toString(),"ftyp");
  const videoDuration=await student.locator("video").evaluate(async video=>{
    if(video.readyState<1) await new Promise((resolve,reject)=>{video.addEventListener("loadedmetadata",resolve,{once:true});video.addEventListener("error",reject,{once:true});setTimeout(()=>reject(new Error("Chargement vidéo trop long")),8000);});
    await video.play();
    video.pause();
    return video.duration;
  });
  assert.ok(videoDuration>0,"Le lecteur démarre la vidéo déposée.");
  await shot(student,"03-lecteur");
  await student.getByRole("link",{name:"Support PDF de recette"}).click();
  const pdfSrc=await student.getByRole("link",{name:"Ouvrir le PDF"}).getAttribute("href");
  const pdfResponse=await student.request.get(base+pdfSrc);
  assert.equal(pdfResponse.status(),200);
  assert.equal((await pdfResponse.body()).subarray(0,5).toString(),"%PDF-");
  await student.getByRole("button",{name:"Afficher le PDF ici"}).click();
  await visible(student.locator('iframe[title^="PDF"]'));
  await student.getByRole("link",{name:"Vidéo externe de recette"}).click();
  assert.equal(await student.locator('iframe[src*="youtube"]').count(),0);
  const external=await student.getByRole("link",{name:"Ouvrir sur YouTube"}).getAttribute("href");
  assert.match(external,/aqz-KE-bpKQ&t=15$/);
  await student.route("https://www.youtube-nocookie.com/**",route=>route.fulfill({status:200,contentType:"text/plain",body:"Lecteur externe simulé pour la recette."}));
  await student.getByRole("button",{name:"Lire la vidéo YouTube"}).click();
  const ytFrame=student.locator('iframe[src*="youtube-nocookie.com"]');
  await visible(ytFrame);
  const ytSrc=await ytFrame.getAttribute("src");
  assert.match(ytSrc,/start=15/);
  assert.doesNotMatch(ytSrc,/enablejsapi=1/);
  assert.equal(await ytFrame.getAttribute("referrerpolicy"),"strict-origin-when-cross-origin");
  const statusRes=await student.request.get(base+"/api/assistant");
  assert.equal(statusRes.status(),200);
  const assistantStatus=await statusRes.json();
  assert.ok(assistantStatus.primaryEngine==="deepseek"||assistantStatus.primaryEngine==="ollama");
  await student.getByLabel("Ton message").fill("La vidéo déposée est lisible.");
  await student.getByRole("button",{name:"Publier le message"}).click();
  await checkText(student,"La vidéo déposée est lisible.");
  await visit(prof,teacherPath);
  await checkText(prof,"La vidéo déposée est lisible.");
  await prof.getByLabel("Ton message").fill("Bien reçu, merci pour le retour.");
  await prof.getByRole("button",{name:"Publier le message"}).click();
  await checkText(prof,"Bien reçu, merci pour le retour.");
  await visit(student,"/etudiant");
  await checkText(student,"1 / 4 terminées");
  await shot(student,"04-etudiant");
  console.log("OK demande, refus, nouvelle demande, approbation, vidéo, PDF, progression et discussion");

  const admin=await mk();
  await login(admin,"admin@pfel.test","/admin");
  await shot(admin,"05-admin");
  await admin.getByText("Créer un compte enseignant ou étudiant",{exact:true}).click();
  await admin.getByLabel("Nom complet").fill("Enseignant Recette");
  await admin.getByLabel("Adresse e-mail").fill(newTeacher);
  await admin.getByLabel("Mot de passe initial").fill(password);
  await admin.getByRole("button",{name:"Créer le compte",exact:true}).click();
  await visible(admin.getByRole("row").filter({hasText:newTeacher}));
  const created=await mk();
  await login(created,newTeacher,"/enseignant");
  const courseRow=admin.getByRole("row").filter({hasText:testCourse});
  await courseRow.getByRole("button",{name:"Masquer"}).click();
  await visible(courseRow.getByText("Masqué",{exact:true}));
  assert.equal((await guest.request.get(base+coursePath)).status(),404);
  assert.equal((await student.request.get(base+movieSrc)).status(),404,"Le masquage bloque aussi les fichiers.");
  await courseRow.getByRole("button",{name:"Réautoriser"}).click();
  await visible(courseRow.getByText("Publié",{exact:true}));
  const account=admin.getByRole("row").filter({has:admin.getByText(email,{exact:true})});
  await account.getByRole("button",{name:"Suspendre"}).click();
  await visible(account.getByText("Suspendu",{exact:true}));
  assert.equal((await student.request.get(base+movieSrc)).status(),404,"La suspension révoque la session.");
  await account.getByRole("button",{name:"Réactiver"}).click();
  await visible(account.getByText("Actif",{exact:true}));
  await login(student,email,"/etudiant");
  assert.equal((await student.request.head(base+movieSrc)).status(),200);
  console.log("OK création par rôle, modération et révocation de session");

  const mobile=await mk({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  await visit(mobile,"/");await overflow(mobile,"accueil mobile");await shot(mobile,"06-mobile");
  const dark=await mk({colorScheme:"dark"});
  await visit(dark,"/");await overflow(dark,"accueil sombre");
  assert.equal(await dark.locator("body").evaluate(e=>getComputedStyle(e).backgroundColor),"rgb(23, 26, 34)");
  await shot(dark,"07-sombre");
  assert.deepEqual(errors,[],"Aucune exception JavaScript dans le navigateur.");
  console.log("Recette complète réussie.");
} finally {
  await browser?.close();
  server.kill();
}
