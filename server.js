const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });
const PORT = process.env.PORT || 3000;
const ROOT = __dirname;
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(ROOT, 'data');
const UPLOAD_DIR = process.env.UPLOAD_DIR ? path.resolve(process.env.UPLOAD_DIR) : path.join(ROOT, 'uploads');
const EVENTS_FILE = path.join(DATA_DIR, 'events.json');
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
fs.mkdirSync(DATA_DIR, { recursive: true }); fs.mkdirSync(UPLOAD_DIR, { recursive: true });
function readJson(file, fallback) { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; } }
function writeJson(file, value) { fs.writeFileSync(file, JSON.stringify(value, null, 2)); }
let events = readJson(EVENTS_FILE, []);
let settings = readJson(SETTINGS_FILE, { youtube_live_url: '', event_title: 'ANNUAL DAY 2027', tagline: 'Celebrating Talent • Creativity • Excellence' });
let currentIndex = 0, remaining = events[0]?.durationSeconds || 300, running = false, lastTick = Date.now();
const sessions = new Map();
const upload = multer({ storage: multer.diskStorage({ destination: UPLOAD_DIR, filename: (req, file, cb) => cb(null, `${Date.now()}-${crypto.randomBytes(5).toString('hex')}${path.extname(file.originalname).toLowerCase()}`) }), limits: { fileSize: 8 * 1024 * 1024 }, fileFilter: (req, file, cb) => cb(null, /^image\/(jpeg|png|webp|gif)$/.test(file.mimetype)) });
app.use(express.json({ limit: '1mb' }));
app.use('/uploads', express.static(UPLOAD_DIR));
app.use(express.static(path.join(ROOT, 'public')));
function safeEqual(a,b) { const x=Buffer.from(String(a||'')), y=Buffer.from(String(b||'')); return x.length===y.length && crypto.timingSafeEqual(x,y); }
function auth(req,res,next) { const token=(req.headers.authorization||'').replace(/^Bearer\s+/i,''); const exp=sessions.get(token); if (!token || !exp || exp<Date.now()) return res.status(401).json({success:false,message:'Please log in again.'}); next(); }
function publicEvent(e) { return e || { id:'', name:'Waiting for the first event', category:'', durationSeconds:0, image_url:'', show_grade:false }; }
function state() { return { current:publicEvent(events[currentIndex]), next:publicEvent(events[currentIndex+1]), remaining:Math.max(0,Math.ceil(remaining)), running, currentIndex, total:events.length, settings }; }
function broadcast() { io.emit('state', state()); }
function saveEvents() { writeJson(EVENTS_FILE, events); }
function clampDuration(n) { return Math.max(10, Math.min(7200, Math.floor(Number(n)||300))); }
function selectEvent(index, autoStart=false) { if (!events.length) { currentIndex=0; remaining=0; running=false; broadcast(); return; } currentIndex=Math.max(0,Math.min(index,events.length-1)); remaining=clampDuration(events[currentIndex].durationSeconds); running=autoStart; lastTick=Date.now(); broadcast(); }
app.get('/api/state',(req,res)=>res.json({success:true,state:state()}));
app.post('/api/admin/login',(req,res)=>{ if (!ADMIN_PASSWORD) return res.status(503).json({success:false,message:'Set ADMIN_PASSWORD in the hosting environment first.'}); if (!safeEqual(req.body.password,ADMIN_PASSWORD)) return res.status(401).json({success:false,message:'Incorrect password.'}); const token=crypto.randomBytes(32).toString('hex'); sessions.set(token,Date.now()+12*60*60*1000); res.json({success:true,token}); });
app.post('/api/admin/logout',auth,(req,res)=>{ const token=(req.headers.authorization||'').replace(/^Bearer\s+/i,''); sessions.delete(token); res.json({success:true}); });
app.get('/api/admin/events',auth,(req,res)=>res.json({success:true,events}));
app.post('/api/admin/events',auth,(req,res)=>{ const {name,category='',durationSeconds=300,image_url='',show_grade=true}=req.body; if (!String(name||'').trim()) return res.status(400).json({success:false,message:'Event name is required.'}); const event={id:crypto.randomUUID(),name:String(name).trim(),category:String(category).trim(),durationSeconds:clampDuration(durationSeconds),image_url:String(image_url),show_grade:show_grade!==false}; events.push(event); saveEvents(); if(events.length===1) selectEvent(0,false); else broadcast(); res.json({success:true,event,events}); });
app.put('/api/admin/events/:id',auth,(req,res)=>{ const i=events.findIndex(e=>e.id===req.params.id); if(i<0)return res.status(404).json({success:false,message:'Event not found.'}); const b=req.body; events[i]={...events[i],name:String(b.name??events[i].name).trim(),category:String(b.category??events[i].category),durationSeconds:clampDuration(b.durationSeconds??events[i].durationSeconds),image_url:String(b.image_url??events[i].image_url),show_grade:b.show_grade!==false}; saveEvents(); if(i===currentIndex)remaining=events[i].durationSeconds; broadcast(); res.json({success:true,events}); });
app.delete('/api/admin/events/:id',auth,(req,res)=>{ const i=events.findIndex(e=>e.id===req.params.id); if(i<0)return res.status(404).json({success:false,message:'Event not found.'}); events.splice(i,1); if(!events.length){currentIndex=0;remaining=0;running=false;} else if(i<currentIndex)currentIndex--; else if(i===currentIndex){currentIndex=Math.min(currentIndex,events.length-1);remaining=events[currentIndex].durationSeconds;running=false;} saveEvents();broadcast();res.json({success:true,events}); });
app.post('/api/admin/reorder',auth,(req,res)=>{ const ids=req.body.ids; if(!Array.isArray(ids)||ids.length!==events.length||new Set(ids).size!==events.length)return res.status(400).json({success:false,message:'Invalid event order.'}); const currentId=events[currentIndex]?.id; events=ids.map(id=>events.find(e=>e.id===id)).filter(Boolean); currentIndex=Math.max(0,events.findIndex(e=>e.id===currentId)); if(currentIndex<0)currentIndex=0; saveEvents();broadcast();res.json({success:true,events}); });
app.post('/api/admin/action',auth,(req,res)=>{ const {action,minutes,seconds}=req.body; if(action==='start'){if(events.length)running=true;lastTick=Date.now();} else if(action==='pause'){running=false;} else if(action==='next'){selectEvent(Math.min(currentIndex+1,events.length-1),false);return res.json({success:true,state:state()});} else if(action==='previous'){selectEvent(Math.max(0,currentIndex-1),false);return res.json({success:true,state:state()});} else if(action==='reset'){remaining=events[currentIndex]?.durationSeconds||0;running=false;} else if(action==='duration'){remaining=clampDuration((Number(minutes)||0)*60+(Number(seconds)||0));running=false;if(events[currentIndex])events[currentIndex].durationSeconds=remaining;saveEvents();} else return res.status(400).json({success:false,message:'Unknown action.'}); broadcast();res.json({success:true,state:state()}); });
app.post('/api/admin/select/:id',auth,(req,res)=>{const i=events.findIndex(e=>e.id===req.params.id);if(i<0)return res.status(404).json({success:false,message:'Event not found.'});selectEvent(i,false);res.json({success:true,state:state()});});
app.post('/api/admin/upload',auth,upload.single('image'),(req,res)=>{if(!req.file)return res.status(400).json({success:false,message:'Choose a JPG, PNG, WEBP or GIF image under 8 MB.'});res.json({success:true,url:`/uploads/${req.file.filename}`});});
app.put('/api/admin/settings',auth,(req,res)=>{settings={...settings,youtube_live_url:String(req.body.youtube_live_url||'').trim(),event_title:String(req.body.event_title||'ANNUAL DAY 2027').trim(),tagline:String(req.body.tagline||'').trim()};writeJson(SETTINGS_FILE,settings);broadcast();res.json({success:true,settings});});
io.on('connection',socket=>socket.emit('state',state()));
setInterval(()=>{if(running&&events.length){const now=Date.now();remaining-=(now-lastTick)/1000;lastTick=now;if(remaining<=0){remaining=0;running=false;}broadcast();}},500);
app.get('/health',(req,res)=>res.json({ok:true,service:'DPS Nadergul Annual Day Portal'}));
server.listen(PORT,()=>console.log(`Annual Day portal running on ${PORT}`));
