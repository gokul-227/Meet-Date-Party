import {mkdir,writeFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import sharp from 'sharp';
import {pool,transaction} from '../src/server/db.ts';
import {passwordHash} from '../src/server/security.ts';

if(process.env.NODE_ENV==='production')throw new Error('Synthetic seeds are forbidden in production');
const databaseHost=new URL(process.env.DATABASE_URL||'postgres://pairly:pairly_local@127.0.0.1:55439/pairly').hostname;
if(!['127.0.0.1','localhost','[::1]','db'].includes(databaseHost))throw new Error('Synthetic seeds require an explicitly local database');
const demoPassword='PairlyDemo!2026';
const people=[
 {email:'alex@pairly.test',name:'Alex',gender:'nonbinary',bio:'Slow mornings, long walks, and finding the best little coffee spots. Always up for a conversation that goes somewhere.',interests:['Coffee','Art','Hiking'],color:'#e9a988',shirt:'#637d78'},
 {email:'maya@pairly.test',name:'Maya',gender:'woman',bio:'A little art, a lot of curiosity. Looking for someone to wander through galleries and get wonderfully lost with.',interests:['Art','Travel','Photography'],color:'#d19b80',shirt:'#d26275'},
 {email:'noah@pairly.test',name:'Noah',gender:'man',bio:'Weekend baker, everyday optimist. My best recipes come with a good playlist and excellent company.',interests:['Cooking','Music','Dogs'],color:'#d7a481',shirt:'#8185ae'},
 {email:'jules@pairly.test',name:'Jules',gender:'nonbinary',bio:'A book in my bag and a new trail on my list. Tell me about the place that made you feel most like yourself.',interests:['Books','Hiking','Coffee'],color:'#bb826b',shirt:'#657d96'},
 {email:'lena@pairly.test',name:'Lena',gender:'woman',bio:'Collecting tiny adventures, film photos, and songs that feel like summer. Let’s find our next favourite thing.',interests:['Photography','Cinema','Music'],color:'#e0ae8a',shirt:'#d29a57'},
 {email:'sam@pairly.test',name:'Sam',gender:'man',bio:'Big on thoughtful questions and small acts of kindness. Usually outside, probably planning dinner.',interests:['Running','Cooking','Travel'],color:'#b9866e',shirt:'#b96558'},
 {email:'admin@pairly.test',name:'Pairly Admin',gender:'nonbinary',bio:'Synthetic local moderation administrator.',interests:['Design'],color:'#dbab8d',shirt:'#665980'},
];
await mkdir('.data/media',{recursive:true});
const ids=await transaction(async q=>{
 const ids:Record<string,string>={};
 for(const [index,p] of people.entries()){
  const existing=(await q('SELECT id FROM users WHERE email=$1',[p.email])).rows[0];
  const user=existing||(await q('INSERT INTO users(email,password_hash,dob,email_verified,role) VALUES($1,$2,$3,true,$4) RETURNING id',[p.email,passwordHash(demoPassword),`${1995-index}-05-14`,p.email.startsWith('admin')?'admin':'user'])).rows[0];
  ids[p.email]=user.id;
  // Idempotent seed: preserve local edits and interactions on subsequent runs.
  await q(`INSERT INTO profiles(user_id,name,bio,gender,city,latitude,longitude,location_consent,interests,attributes,complete,onboarding_step,visible) VALUES($1,$2,$3,$4,'Berlin',$5,$6,true,$7,$8,true,13,$9) ON CONFLICT(user_id) DO NOTHING`,[user.id,p.name,p.bio,p.gender,52.52+index*.005,13.405+index*.004,p.interests,JSON.stringify({'Looking for':'A meaningful connection','My ideal Sunday':'A slow start, a little adventure','Languages':'English, German'}),!p.email.startsWith('admin')]);
  await q('INSERT INTO discovery_preferences(user_id,min_age,max_age,distance_km) VALUES($1,18,60,150) ON CONFLICT DO NOTHING',[user.id]);
  if(!(await q('SELECT 1 FROM profile_photos WHERE user_id=$1',[user.id])).rowCount){
   for(let photo=0;photo<2;photo++){
    const key=randomUUID()+'.webp';
    const svg=`<svg width="900" height="1200" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="bg" x2="1" y2="1"><stop stop-color="${photo?'#efddd0':'#e5dcd1'}"/><stop offset="1" stop-color="${photo?'#c6d3c2':'#c9d6d7'}"/></linearGradient></defs><rect width="900" height="1200" fill="url(#bg)"/><circle cx="730" cy="220" r="150" fill="#fff9e8" opacity=".6"/><path d="M0 890Q200 650 420 920T900 810V1200H0" fill="#9bab94" opacity=".45"/><ellipse cx="450" cy="1320" rx="380" ry="570" fill="${p.shirt}"/><rect x="382" y="565" width="136" height="220" rx="55" fill="${p.color}"/><ellipse cx="450" cy="470" rx="185" ry="245" fill="${p.color}"/><path d="M265 470Q210 130 450 150Q710 150 640 490L590 340Q430 420 310 340Z" fill="#493a36"/><path d="M355 480h35m120 0h35" stroke="#493a36" stroke-width="10" stroke-linecap="round"/><path d="M410 590Q450 618 492 590" fill="none" stroke="#8b5553" stroke-width="9" stroke-linecap="round"/><text x="45" y="80" fill="#5f655b" font-family="sans-serif" font-size="22" letter-spacing="5">SYNTHETIC PAIRLY PROFILE</text></svg>`;
    await writeFile('.data/media/'+key,await sharp(Buffer.from(svg)).webp({quality:85}).toBuffer());
    await q('INSERT INTO profile_photos(user_id,storage_key,position) VALUES($1,$2,$3)',[user.id,key,photo]);
   }
  }
 }
 const alex=ids['alex@pairly.test'],maya=ids['maya@pairly.test'],jules=ids['jules@pairly.test'];
 // Maya already likes Alex, allowing a real mutual match from the discovery action.
 await q("INSERT INTO likes(actor_id,target_id,kind) VALUES($1,$2,'like') ON CONFLICT DO NOTHING",[maya,alex]);
 // One persisted starter conversation, independent of discovery.
 for(const [a,b] of [[alex,jules],[jules,alex]])await q('INSERT INTO likes(actor_id,target_id) VALUES($1,$2) ON CONFLICT DO NOTHING',[a,b]);
 const m=(await q('INSERT INTO matches(user_a,user_b) VALUES(least($1::uuid,$2::uuid),greatest($1::uuid,$2::uuid)) ON CONFLICT(user_a,user_b) DO UPDATE SET user_a=excluded.user_a RETURNING id',[alex,jules])).rows[0];
 const c=(await q('INSERT INTO conversations(match_id) VALUES($1) ON CONFLICT(match_id) DO UPDATE SET match_id=excluded.match_id RETURNING id',[m.id])).rows[0];
 if(!(await q('SELECT 1 FROM messages WHERE conversation_id=$1',[c.id])).rowCount)await q('INSERT INTO messages(conversation_id,sender_id,body,client_id) VALUES($1,$2,$3,$4)',[c.id,jules,'Hey Alex! Coffee and a bookshop sounds like a pretty great Sunday. What are you reading lately?',randomUUID()]);
 return ids;
});
console.log('Synthetic local data ready. Sign in with alex@pairly.test or admin@pairly.test; password: '+demoPassword);
console.log('Seed is idempotent and does not reset existing local interactions. Never use these accounts outside local development.');
await pool.end();
