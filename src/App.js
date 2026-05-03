import { useState, useEffect, useCallback } from "react"
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from "recharts"
// --- IMPORT FIREBASE ---
import { auth, db } from "./firebase"
import { 
  createUserWithEmailAndPassword, 
  signInWithEmailAndPassword, 
  signOut, 
  onAuthStateChanged 
} from "firebase/auth"
import { doc, getDoc, setDoc, onSnapshot } from "firebase/firestore"

/* ─── HELPERS ─── */
const fmt = (v, cur='IDR', rates={}) => {
  if (v===undefined||v===null) return cur==='IDR'?'Rp0':`${cur} 0`
  if (cur==='IDR') return 'Rp'+Math.abs(Math.round(v)).toLocaleString('id-ID')
  const r=rates[cur]||1, base=rates['IDR']||1
  const c=(v/base)*r, abs=Math.abs(c)
  const sym={USD:'$',EUR:'€',JPY:'¥',GBP:'£',SGD:'S$',MYR:'RM',AUD:'A$',CNY:'¥',SAR:'SR',KRW:'₩'}[cur]||cur+' '
  const f=cur==='JPY'||cur==='KRW'?Math.round(abs).toLocaleString():abs.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})
  return (v<0?'-':'')+sym+f
}
const fmtDate = d=>d?new Date(d).toLocaleDateString('id-ID',{day:'numeric',month:'short',year:'numeric'}):''
const today = ()=>new Date().toISOString().split('T')[0]
const uid = ()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6)
const PIE_COLORS=['#6366F1','#10B981','#F59E0B','#EF4444','#8B5CF6','#06B6D4','#F97316','#84CC16','#EC4899','#14B8A6']
const defaultData = ()=>({transactions:[],installments:[],debts:[],goals:[],accounts:[],investments:[]})

/* ─── CONSTANTS ─── */
const CURRENCIES=[
  {code:'IDR',name:'Rupiah Indonesia',flag:'🇮🇩'},{code:'USD',name:'US Dollar',flag:'🇺🇸'},
  {code:'JPY',name:'Japanese Yen',flag:'🇯🇵'},{code:'EUR',name:'Euro',flag:'🇪🇺'},
  {code:'GBP',name:'British Pound',flag:'🇬🇧'},{code:'SGD',name:'Singapore Dollar',flag:'🇸🇬'},
  {code:'MYR',name:'Malaysian Ringgit',flag:'🇲🇾'},{code:'AUD',name:'Australian Dollar',flag:'🇦🇺'},
  {code:'CNY',name:'Chinese Yuan',flag:'🇨🇳'},{code:'SAR',name:'Saudi Riyal',flag:'🇸🇦'},
  {code:'KRW',name:'Korean Won',flag:'🇰🇷'},
]

const WS_PRESETS = [
  {icon:'👤',name:'Pribadi',color:'#6366F1'},{icon:'💼',name:'Bisnis',color:'#F59E0B'},
  {icon:'👨‍👩‍👧',name:'Keluarga',color:'#10B981'},{icon:'👛',name:'Dompet 1',color:'#EC4899'},
  {icon:'💰',name:'Dompet 2',color:'#F97316'},{icon:'🏠',name:'Rumah',color:'#06B6D4'},
  {icon:'🚗',name:'Kendaraan',color:'#EF4444'},{icon:'🎯',name:'Tabungan',color:'#8B5CF6'},
  {icon:'📦',name:'Lainnya',color:'#64748B'},
]

const BANK_LIST=[
  {id:'bca',name:'BCA',color:'#005BAB',bg:'#E8F0F9',emoji:'🏦'},
  {id:'mandiri',name:'Mandiri',color:'#003D82',bg:'#E6EEF8',emoji:'🏦'},
  {id:'bri',name:'BRI',color:'#003F87',bg:'#E6EDF8',emoji:'🏦'},
  {id:'bni',name:'BNI',color:'#F26522',bg:'#FEF0E8',emoji:'🏦'},
  {id:'bsi',name:'BSI',color:'#00833E',bg:'#E6F4EC',emoji:'🏦'},
  {id:'cimb',name:'CIMB Niaga',color:'#CC0000',bg:'#FAEAEA',emoji:'🏦'},
  {id:'gopay',name:'GoPay',color:'#00AED6',bg:'#E5F6FB',emoji:'💚'},
  {id:'ovo',name:'OVO',color:'#4C3494',bg:'#EDEBF7',emoji:'💜'},
  {id:'dana',name:'DANA',color:'#118EEA',bg:'#E7F3FD',emoji:'💙'},
  {id:'spay',name:'ShopeePay',color:'#EE4D2D',bg:'#FDECEA',emoji:'🧡'},
  {id:'jago',name:'Bank Jago',color:'#00C853',bg:'#E5F9EE',emoji:'🐆'},
  {id:'other',name:'Lainnya',color:'#64748B',bg:'#F1F5F9',emoji:'💰'},
]
const getBank=id=>BANK_LIST.find(b=>b.id===id)||BANK_LIST[BANK_LIST.length-1]

const INVEST_TYPES=[
  {id:'crypto',label:'Cryptocurrency',icon:'🪙',color:'#F59E0B'},
  {id:'stock_id',label:'Saham Indonesia',icon:'📈',color:'#6366F1'},
  {id:'stock_global',label:'Saham Global',icon:'🌍',color:'#3B82F6'},
  {id:'gold',label:'Emas',icon:'🥇',color:'#D97706'},
  {id:'bond',label:'Obligasi/SBN',icon:'📜',color:'#10B981'},
  {id:'reksadana',label:'Reksa Dana',icon:'📊',color:'#8B5CF6'},
  {id:'property',label:'Properti',icon:'🏠',color:'#EF4444'},
  {id:'other',label:'Lainnya',icon:'💼',color:'#64748B'},
]
const getIT=id=>INVEST_TYPES.find(t=>t.id===id)||INVEST_TYPES[INVEST_TYPES.length-1]

const CRYPTO_MAP={BTC:'bitcoin',ETH:'ethereum',BNB:'binancecoin',SOL:'solana',XRP:'ripple',ADA:'cardano',DOGE:'dogecoin',MATIC:'matic-network',DOT:'polkadot',AVAX:'avalanche-2',LINK:'chainlink',UNI:'uniswap',USDT:'tether',USDC:'usd-coin',TRX:'tron',LTC:'litecoin'}
const IDX_POP=['BBCA','TLKM','BMRI','BBRI','ASII','GOTO','BRIS','BRPT','INDF','UNVR','ANTM']
const GLOBAL_POP=[['AAPL','Apple'],['MSFT','Microsoft'],['GOOGL','Alphabet'],['AMZN','Amazon'],['NVDA','NVIDIA'],['META','Meta'],['TSLA','Tesla'],['JPM','JPMorgan'],['V','Visa'],['TSM','TSMC']]
const CRYPTO_LIST=[['BTC','Bitcoin'],['ETH','Ethereum'],['BNB','BNB'],['SOL','Solana'],['XRP','XRP'],['ADA','Cardano'],['DOGE','Dogecoin'],['MATIC','Polygon'],['AVAX','Avalanche'],['LINK','Chainlink']]

const LANGUAGES=[
  {code:'id',name:'Bahasa Indonesia',flag:'🇮🇩',native:'Indonesia'},
  {code:'en',name:'English',flag:'🇺🇸',native:'English'},
  {code:'ja',name:'日本語',flag:'🇯🇵',native:'日本語'},
]
const T={
  id:{dashboard:'Dashboard',rekening:'Rekening',investasi:'Investasi',pendapatan:'Pendapatan',pengeluaran:'Pengeluaran',cicilan:'Cicilan',hutang:'Hutang & Piutang',goal:'Goal Impian',ai:'Asisten AI',pengaturan:'Pengaturan',workspace:'Workspace'},
  en:{dashboard:'Dashboard',rekening:'Accounts',investasi:'Investments',pendapatan:'Income',pengeluaran:'Expenses',cicilan:'Installments',hutang:'Debts',goal:'Goals',ai:'AI Assistant',pengaturan:'Settings',workspace:'Workspace'},
  ja:{dashboard:'ダッシュボード',rekening:'口座',investasi:'投資',pendapatan:'収入',pengeluaran:'支出',cicilan:'分割払い',hutang:'借金',goal:'目標',ai:'AIアシスタント',pengaturan:'設定',workspace:'ワーク'},
}
const AVATAR_EMOJIS=['👤','😊','😎','🧑','👨','👩','🧑‍💻','👨‍💼','👩‍💼','🧑‍🎓','🦸','🧑‍🍳']

export default function App() {
  /* ── AUTH ── */
  const [isLoggedIn, setIsLoggedIn] = useState(false)
  const [authUser, setAuthUser] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)

  /* ── WORKSPACE ── */
  const [workspaces, setWorkspaces] = useState([{id:'ws_personal',name:'Pribadi',icon:'👤',color:'#6366F1',createdAt:new Date().toISOString()}])
  const [activeWsId, setActiveWsId] = useState('ws_personal')
  const [wsData, setWsData] = useState({'ws_personal':defaultData()})

  /* ── DERIVED DATA ── */
  const data = wsData[activeWsId] || defaultData()
  const setData = fn => setWsData(p=>({...p,[activeWsId]:typeof fn==='function'?fn(p[activeWsId]||defaultData()):fn}))

  /* ── UI STATE ── */
  const [page, setPage] = useState('dashboard')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [wsModal, setWsModal] = useState(false)
  const [period, setPeriod] = useState('month')
  const [dateRange, setDateRange] = useState({
    start:new Date(new Date().getFullYear(),new Date().getMonth(),1).toISOString().split('T')[0],
    end:new Date(new Date().getFullYear(),new Date().getMonth()+1,0).toISOString().split('T')[0]
  })
  const [modal, setModal] = useState(null)
  const [editAccId, setEditAccId] = useState(null)

  /* ── CURRENCY / PRICES ── */
  const [currency, setCurrency] = useState('IDR')
  const [showCurrencyModal, setShowCurrencyModal] = useState(false)
  const [xRates, setXRates] = useState({IDR:1})
  const [cryptoP, setCryptoP] = useState({})
  const [loadingP, setLoadingP] = useState(false)
  const [lastRefresh, setLastRefresh] = useState(null)

  /* ── AI ── */
  const [aiMsgs, setAiMsgs] = useState([{role:'assistant',content:'Halo! Saya asisten keuangan AI Anda 👋\n\nTanyakan apa saja tentang keuangan atau investasi!'}])
  const [aiInput, setAiInput] = useState('')
  const [aiLoad, setAiLoad] = useState(false)

  /* ── SETTINGS ── */
  const [darkMode, setDarkMode] = useState(false)
  const [language, setLanguage] = useState('id')
  const [userName, setUserName] = useState('Pengguna')
  const [userAvatar, setUserAvatar] = useState('👤')
  const [userEmail, setUserEmail] = useState('')
  const [pin, setPin] = useState('')
  const [notifBudget, setNotifBudget] = useState(true)
  const [notifGoal, setNotifGoal] = useState(true)
  const [notifDebt, setNotifDebt] = useState(true)
  const [autoRefresh, setAutoRefresh] = useState('off')
  const [joinDate] = useState(()=>new Date().toISOString().split('T')[0])

  /* ── FIREBASE AUTH & SYNC ── */
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        setAuthUser(user);
        setIsLoggedIn(true);
        // Load finance data from Firestore
        const docRef = doc(db, "user_finance", user.uid);
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          const sv = docSnap.data();
          if (sv.workspaces) setWorkspaces(sv.workspaces);
          if (sv.activeWsId) setActiveWsId(sv.activeWsId);
          if (sv.wsData) setWsData(sv.wsData);
          if (sv.currency) setCurrency(sv.currency);
          if (sv.settings) {
            const st = sv.settings;
            if (st.darkMode !== undefined) setDarkMode(st.darkMode);
            if (st.language) setLanguage(st.language);
            if (st.userName) setUserName(st.userName);
            if (st.userAvatar) setUserAvatar(st.userAvatar);
            if (st.userEmail) setUserEmail(st.userEmail);
            if (st.pin !== undefined) setPin(st.pin);
            if (st.notifBudget !== undefined) setNotifBudget(st.notifBudget);
            if (st.notifGoal !== undefined) setNotifGoal(st.notifGoal);
            if (st.notifDebt !== undefined) setNotifDebt(st.notifDebt);
            if (st.autoRefresh) setAutoRefresh(st.autoRefresh);
          }
        }
      } else {
        setIsLoggedIn(false);
        setAuthUser(null);
      }
      setAuthLoading(false);
    });
    return () => unsubscribe();
  }, []);

  /* ── CLOUD SAVE ── */
 /* ── PERBAIKAN LOGIKA CLOUD SAVE ── */
/* ── LOGIKA CLOUD SAVE STABIL ── */
useEffect(() => {
  let isMounted = true;

  const saveData = async () => {
    // Validasi ketat: Hanya simpan jika user login, punya UID, dan data tidak kosong
    if (isLoggedIn && authUser?.uid && workspaces?.length > 0) {
      try {
        const userDoc = doc(db, "user_finance", authUser.uid);
        await setDoc(userDoc, {
          workspaces,
          activeWsId,
          wsData,
          currency,
          settings: { darkMode, language, userName, userAvatar }
        }, { merge: true });
        
        if (isMounted) console.log("✅ Sync Berhasil");
      } catch (e) {
        // Abaikan error abort karena itu normal di React Strict Mode
        if (e.name !== 'AbortError' && isMounted) {
          console.error("Sync error:", e);
        }
      }
    }
  };

  // Gunakan debounce 3 detik agar tidak spam request
  const timeoutId = setTimeout(saveData, 3000);

  return () => {
    isMounted = false;
    clearTimeout(timeoutId);
  };
}, [workspaces, activeWsId, wsData, currency, darkMode, isLoggedIn, authUser]);

  /* ── WORKSPACE CRUD ── */
  const addWorkspace = (ws)=>{
    const id='ws_'+uid()
    setWorkspaces(p=>[...p,{...ws,id,createdAt:new Date().toISOString()}])
    setWsData(p=>({...p,[id]:defaultData()}))
    setActiveWsId(id)
    setPage('dashboard')
  }
  const renameWorkspace=(id,name,icon,color)=>setWorkspaces(p=>p.map(w=>w.id===id?{...w,name,icon,color}:w))
  const deleteWorkspace=(id)=>{
    if(workspaces.length<=1){alert('Tidak bisa hapus workspace terakhir!');return}
    const newWs=workspaces.filter(w=>w.id!==id)
    setWorkspaces(newWs)
    setWsData(p=>{const n={...p};delete n[id];return n})
    if(activeWsId===id)setActiveWsId(newWs[0].id)
  }
  const switchWorkspace=(id)=>{setActiveWsId(id);setPage('dashboard');setSidebarOpen(false);setWsModal(false)}

  /* ── FETCH RATES ── */
  const fetchRates=useCallback(async()=>{
    try{const r=await fetch('https://api.exchangerate-api.com/v4/latest/IDR');const j=await r.json();if(j.rates)setXRates({IDR:1,...j.rates})}
    catch{setXRates({IDR:1,USD:0.0000625,EUR:0.0000576,JPY:0.00938,GBP:0.0000495,SGD:0.0000843,MYR:0.000290,AUD:0.0000956,CNY:0.000455,SAR:0.000234,KRW:0.0865})}
  },[])

  const fetchCryptoP=useCallback(async()=>{
    try{
      const ids=[...new Set((data.investments||[]).filter(i=>i.type==='crypto').map(i=>CRYPTO_MAP[i.symbol.toUpperCase()]).filter(Boolean))].join(',')||Object.values(CRYPTO_MAP).slice(0,8).join(',')
      const r=await fetch(`https://api.coingecko.com/api/v3/simple/price?ids=${ids}&vs_currencies=idr,usd&include_24hr_change=true`)
      const j=await r.json();const p={}
      Object.entries(CRYPTO_MAP).forEach(([sym,id])=>{if(j[id])p[sym]={idr:j[id].idr,usd:j[id].usd,change24h:j[id].usd_24h_change||0}})
      setCryptoP(p)
    }catch{}
  },[data.investments])

  const refreshAll=useCallback(async()=>{setLoadingP(true);await Promise.all([fetchRates(),fetchCryptoP()]);setLastRefresh(new Date());setLoadingP(false)},[fetchRates,fetchCryptoP])
  useEffect(()=>{fetchRates();fetchCryptoP()},[])

  /* ── THEME ── */
  const th={
    bg:darkMode?'#0D0D1A':'#F0F2FF',
    card:darkMode?'#161625':'#fff',
    cardBorder:darkMode?'#252540':'#E2E8F0',
    text:darkMode?'#F1F5F9':'#0F172A',
    textSub:darkMode?'#94A3B8':'#475569',
    textMuted:darkMode?'#475569':'#94A3B8',
    input:darkMode?'#1E1E35':'#fff',
    inputBorder:darkMode?'#353558':'#E2E8F0',
    inputText:darkMode?'#F1F5F9':'#374151',
    label:darkMode?'#94A3B8':'#374151',
    sidebar:'#0D0D1A',
    sidebarBorder:'#1A1A30',
    header:darkMode?'#0D0D1A':'#fff',
    headerBorder:darkMode?'#1A1A30':'#E2E8F0',
    navActiveBg:'rgba(99,102,241,0.18)',
    divider:darkMode?'#1A1A30':'#F1F5F9',
  }
  const t=key=>(T[language]||T['id'])[key]||T['id'][key]||key
  const fmtC=v=>fmt(v,currency,xRates)

  /* ── DATE FILTER ── */
  const setPF=p=>{
    setPeriod(p);const now=new Date()
    if(p==='today'){const d=today();setDateRange({start:d,end:d})}
    else if(p==='week'){const s=new Date(now),e=new Date(now);s.setDate(now.getDate()-now.getDay());e.setDate(now.getDate()+(6-now.getDay()));setDateRange({start:s.toISOString().split('T')[0],end:e.toISOString().split('T')[0]})}
    else if(p==='month'){setDateRange({start:new Date(now.getFullYear(),now.getMonth(),1).toISOString().split('T')[0],end:new Date(now.getFullYear(),now.getMonth()+1,0).toISOString().split('T')[0]})}
  }
  const filtTx=(data.transactions||[]).filter(t=>{const d=new Date(t.date),s=new Date(dateRange.start),e=new Date(dateRange.end);e.setHours(23,59,59);return d>=s&&d<=e})
  const totIn=filtTx.filter(t=>t.type==='income').reduce((s,t)=>s+t.amount,0)
  const totOut=filtTx.filter(t=>t.type==='expense').reduce((s,t)=>s+t.amount,0)
  const totBal=totIn-totOut
  const totInst=(data.installments||[]).reduce((s,i)=>s+i.totalAmount,0)
  const mthInst=(data.installments||[]).reduce((s,i)=>s+i.monthlyAmount,0)
  const totDebt=(data.debts||[]).filter(d=>d.type==='hutang').reduce((s,d)=>s+d.amount,0)
  const totRec=(data.debts||[]).filter(d=>d.type==='piutang').reduce((s,d)=>s+d.amount,0)
  const totGoal=(data.goals||[]).reduce((s,g)=>s+g.targetAmount,0)
  const freeBal=totBal-mthInst
  const totAccBal=(data.accounts||[]).reduce((s,a)=>s+(a.balance||0),0)
  const getCat=type=>{const c={};filtTx.filter(t=>t.type===type).forEach(t=>{c[t.category]=(c[t.category]||0)+t.amount});return Object.entries(c).map(([name,value])=>({name,value}))}

  /* ── INVESTMENT CALC ── */
  const getCurP=inv=>{if(inv.type==='crypto'){const p=cryptoP[inv.symbol.toUpperCase()];return p?p.idr:(inv.curPriceIDR||inv.buyPriceIDR)}return inv.curPriceIDR||inv.buyPriceIDR}
  const portData=(data.investments||[]).map(inv=>{const cp=getCurP(inv),cv=cp*inv.quantity,bv=inv.buyPriceIDR*inv.quantity,gain=cv-bv,gainPct=bv>0?(gain/bv)*100:0;return{...inv,cp,cv,bv,gain,gainPct,change24h:inv.type==='crypto'?(cryptoP[inv.symbol.toUpperCase()]?.change24h||0):0}})
  const totPortVal=portData.reduce((s,i)=>s+i.cv,0)
  const totPortCost=portData.reduce((s,i)=>s+i.bv,0)
  const totPortGain=totPortVal-totPortCost
  const totPortGainPct=totPortCost>0?(totPortGain/totPortCost)*100:0
  const portByType=INVEST_TYPES.map(t=>({name:t.label,value:portData.filter(i=>i.type===t.id).reduce((s,i)=>s+i.cv,0),color:t.color,icon:t.icon})).filter(t=>t.value>0)

  /* ── TREND ── */
  const trendData=Array.from({length:7},(_,i)=>{const d=new Date();d.setDate(d.getDate()-(6-i));const ds=d.toISOString().split('T')[0];const dtx=(data.transactions||[]).filter(t=>t.date===ds);return{date:d.toLocaleDateString('id-ID',{day:'numeric',month:'short'}),pemasukan:dtx.filter(t=>t.type==='income').reduce((s,t)=>s+t.amount,0),pengeluaran:dtx.filter(t=>t.type==='expense').reduce((s,t)=>s+t.amount,0)}})

  /* ── CRUD ── */
  const addTx=v=>setData(p=>({...p,transactions:[{id:uid(),...v},...(p.transactions||[])]}))
  const addInst=v=>setData(p=>({...p,installments:[{id:uid(),...v},...(p.installments||[])]}))
  const addDebt=v=>setData(p=>({...p,debts:[{id:uid(),...v},...(p.debts||[])]}))
  const addGoal=v=>setData(p=>({...p,goals:[{id:uid(),...v},...(p.goals||[])]}))
  const addAcc=v=>setData(p=>({...p,accounts:[{id:uid(),lastUpdated:new Date().toISOString(),...v},...(p.accounts||[])]}))
  const addInv=v=>setData(p=>({...p,investments:[{id:uid(),addedAt:new Date().toISOString(),...v},...(p.investments||[])]}))
  const delTx=id=>setData(p=>({...p,transactions:(p.transactions||[]).filter(t=>t.id!==id)}))
  const delInst=id=>setData(p=>({...p,installments:(p.installments||[]).filter(i=>i.id!==id)}))
  const delDebt=id=>setData(p=>({...p,debts:(p.debts||[]).filter(d=>d.id!==id)}))
  const delGoal=id=>setData(p=>({...p,goals:(p.goals||[]).filter(g=>g.id!==id)}))
  const delAcc=id=>setData(p=>({...p,accounts:(p.accounts||[]).filter(a=>a.id!==id)}))
  const delInv=id=>setData(p=>({...p,investments:(p.investments||[]).filter(i=>i.id!==id)}))
  const updAccBal=(id,v)=>setData(p=>({...p,accounts:(p.accounts||[]).map(a=>a.id===id?{...a,balance:parseFloat(String(v).replace(/\D/g,''))||0,lastUpdated:new Date().toISOString()}:a)}))
  const updInvPrice=(id,v)=>setData(p=>({...p,investments:(p.investments||[]).map(i=>i.id===id?{...i,curPriceIDR:parseFloat(String(v).replace(/[^0-9.]/g,''))||i.buyPriceIDR}:i)}))

  /* ── AUTH HANDLERS ── */
  const handleLogout=async()=>{
    try { await signOut(auth); setIsLoggedIn(false); setAuthUser(null); } catch (e) { console.error(e); }
  }

  /* ── AI ── */
  const sendAI=async()=>{
    if(!aiInput.trim()||aiLoad)return
    const msg=aiInput.trim();setAiInput('')
    const msgs=[...aiMsgs,{role:'user',content:msg}];setAiMsgs(msgs);setAiLoad(true)
    const ctx=`Workspace: ${workspaces.find(w=>w.id===activeWsId)?.name||'Pribadi'}\nPemasukan: ${fmtC(totIn)}\nPengeluaran: ${fmtC(totOut)}\nSaldo: ${fmtC(totBal)}\nRekening: ${fmtC(totAccBal)}\nPortofolio: ${fmtC(totPortVal)} (gain: ${totPortGainPct.toFixed(1)}%)\nMata uang: ${currency}`
    try{
      const r=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({model:'claude-sonnet-4-20250514',max_tokens:1000,system:`Kamu asisten keuangan AI pribadi. Bantu pengguna dengan analisis keuangan dalam Bahasa Indonesia.\n${ctx}`,messages:msgs.slice(1).map(m=>({role:m.role,content:m.content}))})})
      const d=await r.json();setAiMsgs(p=>[...p,{role:'assistant',content:d.content?.[0]?.text||'Maaf, terjadi kesalahan.'}])
    }catch{setAiMsgs(p=>[...p,{role:'assistant',content:'Maaf, terjadi kesalahan koneksi.'}])}
    setAiLoad(false)
  }

  const nav=[
    {id:'dashboard',icon:'⊞',label:t('dashboard'),emoji:'🏠'},
    {id:'rekening',icon:'⬡',label:t('rekening'),emoji:'🏦'},
    {id:'investasi',icon:'◈',label:t('investasi'),emoji:'📈'},
    {id:'pendapatan',icon:'↑',label:t('pendapatan'),emoji:'💰'},
    {id:'pengeluaran',icon:'↓',label:t('pengeluaran'),emoji:'💸'},
    {id:'cicilan',icon:'⊡',label:t('cicilan'),emoji:'📅'},
    {id:'hutang',icon:'⊘',label:t('hutang'),emoji:'💳'},
    {id:'goal',icon:'◎',label:t('goal'),emoji:'🎯'},
    {id:'ai',icon:'✦',label:t('ai'),emoji:'🤖'},
    {id:'pengaturan',icon:'⊙',label:t('pengaturan'),emoji:'⚙️'},
  ]

  const s={
    card:{background:th.card,borderRadius:'14px',padding:'16px',border:`1px solid ${th.cardBorder}`,marginBottom:'12px'},
    input:{width:'100%',padding:'11px 13px',border:`1px solid ${th.inputBorder}`,borderRadius:'10px',fontSize:'15px',boxSizing:'border-box',marginBottom:'12px',outline:'none',background:th.input,color:th.inputText,fontFamily:'inherit'},
    label:{fontSize:'13px',fontWeight:'600',color:th.label,display:'block',marginBottom:'6px'},
  }

  const activeWs=workspaces.find(w=>w.id===activeWsId)||workspaces[0]
  const selCur=CURRENCIES.find(c=>c.code===currency)||CURRENCIES[0]
  const inCat=getCat('income'),outCat=getCat('expense')

  /* ── GUARDS ── */
  if(authLoading)return(
    <div style={{minHeight:'100vh',background:'linear-gradient(135deg,#0D0D1A,#1a1a3e)',display:'flex',alignItems:'center',justifyContent:'center',flexDirection:'column',gap:'16px'}}>
      <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600;700;800&display=swap" rel="stylesheet"/>
      <div style={{fontSize:'56px',animation:'spin 2s linear infinite'}}>✦</div>
      <div style={{textAlign:'center'}}>
        <p style={{fontSize:'20px',fontWeight:'800',color:'#fff',margin:'0 0 6px',fontFamily:'"Plus Jakarta Sans",sans-serif'}}>Assistant Keuangan AI</p>
        <p style={{fontSize:'13px',color:'rgba(255,255,255,0.5)',margin:0}}>Memuat...</p>
      </div>
      <style>{`@keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}`}</style>
    </div>
  )
  if(!isLoggedIn)return <LoginScreen onLogin={() => setIsLoggedIn(true)}/>

  /* ══════════════════════════════ RENDER ══════════════════════════════ */
  return (
    <div style={{fontFamily:'"Plus Jakarta Sans",system-ui,sans-serif',background:th.bg,minHeight:'100vh',color:th.text,transition:'background 0.3s'}}>
      <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet"/>
      <style>{`*{box-sizing:border-box} ::-webkit-scrollbar{width:4px} ::-webkit-scrollbar-track{background:transparent} ::-webkit-scrollbar-thumb{background:#334155;border-radius:4px} @keyframes fadeSlide{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}`}</style>

      {/* ── SIDEBAR OVERLAY ── */}
      {sidebarOpen&&<div onClick={()=>setSidebarOpen(false)} style={{position:'fixed',inset:0,background:'rgba(0,0,0,0.5)',zIndex:40}}/>}

      {/* ══ SIDEBAR — Compact 80px Leonardo AI Style ══ */}
      <div style={{
        position:'fixed',top:0,
        left:sidebarOpen?0:'-88px',
        width:'80px',height:'100%',
        background:'#0D0D1A',
        zIndex:50,
        transition:'left 0.28s cubic-bezier(0.4,0,0.2,1)',
        display:'flex',flexDirection:'column',
        borderRight:'1px solid #1A1A30',
        boxShadow:sidebarOpen?'4px 0 24px rgba(0,0,0,0.5)':'none',
      }}>

        {/* ── Logo ── */}
        <div style={{padding:'16px 0 12px',borderBottom:'1px solid #1A1A30',flexShrink:0,display:'flex',flexDirection:'column',alignItems:'center',gap:'10px'}}>
          {/* Close btn top-right */}
          <button onClick={()=>setSidebarOpen(false)} style={{position:'absolute',top:'8px',right:'6px',background:'transparent',border:'none',color:'#475569',cursor:'pointer',fontSize:'14px',padding:'3px',lineHeight:1,fontFamily:'inherit'}}>✕</button>
          {/* App icon */}
          <div style={{width:'42px',height:'42px',borderRadius:'14px',background:'linear-gradient(135deg,#6366F1,#8B5CF6)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:'22px',boxShadow:'0 4px 14px rgba(99,102,241,0.45)'}}>✦</div>
          {/* App name */}
          <div style={{textAlign:'center',lineHeight:'1.2'}}>
            <p style={{fontSize:'9px',fontWeight:'800',color:'#fff',margin:0,letterSpacing:'0.3px'}}>ASISTEN</p>
            <p style={{fontSize:'9px',fontWeight:'700',color:'#6366F1',margin:0,letterSpacing:'0.3px'}}>KEUANGAN</p>
          </div>
          {/* Workspace dot */}
          <div onClick={()=>setWsModal(true)} style={{width:'38px',height:'38px',borderRadius:'10px',background:activeWs.color+'22',border:`1.5px solid ${activeWs.color}55`,display:'flex',alignItems:'center',justifyContent:'center',fontSize:'19px',cursor:'pointer',title:activeWs.name}}>
            {activeWs.icon}
          </div>
        </div>

        {/* ── Nav items: icon top, label bottom ── */}
        <nav style={{flex:1,overflowY:'auto',overflowX:'hidden',padding:'8px 0',display:'flex',flexDirection:'column',alignItems:'center',gap:'2px'}}>
          {nav.map(n=>{
            const active=page===n.id
            return(
              <div key={n.id} onClick={()=>{setPage(n.id);setSidebarOpen(false)}}
                style={{
                  width:'64px',
                  display:'flex',flexDirection:'column',alignItems:'center',
                  justifyContent:'center',
                  padding:'8px 4px',
                  borderRadius:'12px',
                  cursor:'pointer',
                  background:active?'rgba(99,102,241,0.18)':'transparent',
                  border:active?'1px solid rgba(99,102,241,0.35)':'1px solid transparent',
                  transition:'all 0.15s',
                  gap:'4px',
                  position:'relative',
                }}>
                {/* Active indicator */}
                {active&&<div style={{position:'absolute',left:0,top:'50%',transform:'translateY(-50%)',width:'3px',height:'26px',background:'linear-gradient(180deg,#6366F1,#8B5CF6)',borderRadius:'0 3px 3px 0'}}/>}
                {/* Icon box */}
                <div style={{
                  width:'34px',height:'34px',borderRadius:'10px',
                  background:active?'linear-gradient(135deg,#6366F1,#8B5CF6)':'rgba(255,255,255,0.06)',
                  display:'flex',alignItems:'center',justifyContent:'center',
                  fontSize:'17px',
                  boxShadow:active?'0 3px 10px rgba(99,102,241,0.5)':'none',
                  transition:'all 0.18s',
                }}>
                  {n.emoji}
                </div>
                {/* Label */}
                <span style={{
                  fontSize:'9px',
                  fontWeight:active?'700':'500',
                  color:active?'#A5B4FC':'#475569',
                  textAlign:'center',
                  lineHeight:'1.2',
                  maxWidth:'60px',
                  overflow:'hidden',
                  whiteSpace:'nowrap',
                  textOverflow:'ellipsis',
                  letterSpacing:'0.1px',
                }}>
                  {n.label}
                </span>
              </div>
            )
          })}
        </nav>

        {/* ── Bottom: avatar + logout ── */}
        <div style={{padding:'10px 0 12px',borderTop:'1px solid #1A1A30',flexShrink:0,display:'flex',flexDirection:'column',alignItems:'center',gap:'6px'}}>
          <div onClick={()=>{setPage('pengaturan');setSidebarOpen(false)}} style={{width:'38px',height:'38px',borderRadius:'50%',background:'rgba(99,102,241,0.15)',border:'1.5px solid rgba(99,102,241,0.3)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:'20px',cursor:'pointer'}}>
            {userAvatar}
          </div>
          <button onClick={handleLogout} style={{width:'52px',padding:'6px 0',background:'rgba(239,68,68,0.1)',border:'1px solid rgba(239,68,68,0.2)',borderRadius:'8px',color:'#F87171',fontSize:'9px',fontWeight:'700',cursor:'pointer',fontFamily:'inherit',letterSpacing:'0.2px'}}>
            Keluar
          </button>
        </div>
      </div>

      {/* ══ HEADER ══ */}
      <div style={{background:th.header,borderBottom:`1px solid ${th.headerBorder}`,padding:'10px 16px',display:'flex',alignItems:'center',gap:'10px',position:'sticky',top:0,zIndex:30,boxShadow:'0 1px 0 rgba(0,0,0,0.05)',backdropFilter:'blur(8px)'}}>
        <button onClick={()=>setSidebarOpen(true)} style={{background:'#6366F1',color:'#fff',border:'none',borderRadius:'10px',width:'36px',height:'36px',fontSize:'18px',cursor:'pointer',display:'flex',alignItems:'center',justifyContent:'center',fontWeight:'700',flexShrink:0}}>≡</button>

        {/* Workspace breadcrumb */}
        <div style={{flex:1,display:'flex',alignItems:'center',gap:'8px',cursor:'pointer',minWidth:0}} onClick={()=>setWsModal(true)}>
          <span style={{fontSize:'16px',flexShrink:0}}>{activeWs.icon}</span>
          <div style={{overflow:'hidden'}}>
            <p style={{fontSize:'14px',fontWeight:'700',color:th.text,margin:0,whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>{activeWs.name}</p>
          </div>
          <span style={{fontSize:'11px',color:th.textMuted,flexShrink:0}}>▾</span>
        </div>

        <button onClick={()=>setShowCurrencyModal(true)} style={{display:'flex',alignItems:'center',gap:'4px',background:'#1E1E35',border:'1px solid #252540',borderRadius:'20px',padding:'5px 10px',cursor:'pointer',flexShrink:0}}>
          <span style={{fontSize:'12px'}}>{selCur.flag}</span>
          <span style={{fontSize:'11px',fontWeight:'800',color:'#fff'}}>{currency}</span>
          {loadingP&&<span style={{fontSize:'9px',color:'#94A3B8'}}>⟳</span>}
        </button>
        <button onClick={()=>setDarkMode(p=>!p)} style={{background:darkMode?'#1E1E35':'#F1F5F9',border:'none',borderRadius:'20px',padding:'6px 8px',cursor:'pointer',fontSize:'14px',flexShrink:0}}>
          {darkMode?'☀️':'🌙'}
        </button>
      </div>

      {/* ══ MAIN PAGES ══ */}
      <div style={{padding:'16px',maxWidth:'520px',margin:'0 auto',paddingBottom:'90px',animation:'fadeSlide 0.3s ease'}}>

        {/* ═ DASHBOARD ═ */}
        {page==='dashboard'&&<>
          <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:'16px'}}>
            <div>
              <p style={{fontSize:'12px',color:th.textMuted,margin:'0 0 2px',fontWeight:'600',letterSpacing:'0.5px',textTransform:'uppercase'}}>Dashboard</p>
              <h1 style={{fontSize:'22px',fontWeight:'800',margin:0,color:th.text}}>{activeWs.icon} {activeWs.name}</h1>
            </div>
            <div style={{background:darkMode?'#1E1E35':'#EEF2FF',borderRadius:'10px',padding:'6px 12px',fontSize:'12px',color:'#6366F1',fontWeight:'700'}}>
              {selCur.flag} {currency}
            </div>
          </div>

          {/* Period filter */}
          <div style={{...s.card,padding:'12px'}}>
            <div style={{display:'flex',gap:'6px',marginBottom:'10px'}}>
              {[['today','Hari Ini'],['week','Minggu'],['month','Bulan Ini']].map(([v,l])=>(
                <button key={v} onClick={()=>setPF(v)} style={{flex:1,padding:'7px',border:`1.5px solid ${period===v?'#6366F1':th.cardBorder}`,borderRadius:'9px',fontSize:'12px',fontWeight:'700',cursor:'pointer',background:period===v?'#6366F1':th.card,color:period===v?'#fff':th.textSub,fontFamily:'inherit'}}>{l}</button>
              ))}
            </div>
            <div style={{display:'flex',gap:'6px',alignItems:'center'}}>
              <input type="date" value={dateRange.start} onChange={e=>setDateRange(p=>({...p,start:e.target.value}))} style={{flex:1,padding:'7px',border:`1px solid ${th.inputBorder}`,borderRadius:'8px',fontSize:'12px',background:th.input,color:th.text,outline:'none'}}/>
              <span style={{fontSize:'11px',color:th.textMuted}}>–</span>
              <input type="date" value={dateRange.end} onChange={e=>setDateRange(p=>({...p,end:e.target.value}))} style={{flex:1,padding:'7px',border:`1px solid ${th.inputBorder}`,borderRadius:'8px',fontSize:'12px',background:th.input,color:th.text,outline:'none'}}/>
              <button onClick={()=>setPeriod('custom')} style={{padding:'7px 10px',background:'#6366F1',color:'#fff',border:'none',borderRadius:'8px',fontSize:'11px',cursor:'pointer',fontWeight:'700',whiteSpace:'nowrap',fontFamily:'inherit'}}>Terapkan</button>
            </div>
          </div>

          {/* Summary cards */}
          {[{label:'Pemasukan',val:totIn,icon:'💰',grad:'linear-gradient(135deg,#10B981,#059669)'},{label:'Pengeluaran',val:totOut,icon:'💸',grad:'linear-gradient(135deg,#EF4444,#DC2626)'},{label:'Saldo',val:totBal,icon:'🧮',grad:'linear-gradient(135deg,#6366F1,#4F46E5)'}].map(c=>(
            <div key={c.label} style={{background:c.grad,borderRadius:'16px',padding:'16px',marginBottom:'10px',display:'flex',justifyContent:'space-between',alignItems:'center',boxShadow:`0 4px 20px ${c.grad.includes('10B981')?'rgba(16,185,129,0.25)':c.grad.includes('EF44')?'rgba(239,68,68,0.25)':'rgba(99,102,241,0.25)'}`}}>
              <div>
                <p style={{fontSize:'12px',color:'rgba(255,255,255,0.75)',margin:'0 0 4px',fontWeight:'600'}}>{c.label}</p>
                <p style={{fontSize:'26px',fontWeight:'800',color:'#fff',margin:0,letterSpacing:'-0.5px'}}>{fmtC(c.val)}</p>
              </div>
              <div style={{fontSize:'24px',background:'rgba(255,255,255,0.15)',borderRadius:'12px',width:'46px',height:'46px',display:'flex',alignItems:'center',justifyContent:'center'}}>{c.icon}</div>
            </div>
          ))}

          {/* Mini cards */}
          <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:'10px',marginBottom:'12px'}}>
            {[{l:`Cicilan (${(data.installments||[]).length})`,v:totInst,s:`/bln: ${fmtC(mthInst)}`,i:'📅',c:'#6366F1',pg:'cicilan'},{l:'Hutang',v:totDebt,s:`Piutang: ${fmtC(totRec)}`,i:'💳',c:'#EF4444',pg:'hutang'},{l:`Goal (${(data.goals||[]).length})`,v:totGoal,s:`Target: ${fmtC(totGoal)}`,i:'🎯',c:'#8B5CF6',pg:'goal'},{l:'Saldo Bebas',v:freeBal,s:freeBal<0?'Defisit':'Surplus',i:'💵',c:freeBal<0?'#EF4444':'#10B981',pg:null,dk:freeBal<0}].map(c=>(
              <div key={c.l} onClick={()=>c.pg&&setPage(c.pg)} style={{...s.card,background:c.dk?'#1E293B':th.card,cursor:c.pg?'pointer':'default',padding:'14px'}}>
                <div style={{display:'flex',alignItems:'center',gap:'6px',marginBottom:'8px'}}><span style={{fontSize:'16px'}}>{c.i}</span><span style={{fontSize:'11px',color:c.dk?'#94A3B8':th.textSub,fontWeight:'600'}}>{c.l}</span></div>
                <p style={{fontSize:'16px',fontWeight:'800',color:c.c,margin:'0 0 2px'}}>{fmtC(c.v)}</p>
                <p style={{fontSize:'11px',color:c.dk?'#64748B':th.textMuted,margin:0}}>{c.s}</p>
              </div>
            ))}
          </div>

          {/* Portfolio */}
          {(data.investments||[]).length>0&&(
            <div style={{background:'linear-gradient(135deg,#0F172A,#1a1a3e)',borderRadius:'16px',padding:'16px',marginBottom:'12px',cursor:'pointer',border:'1px solid #252540'}} onClick={()=>setPage('investasi')}>
              <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:'10px'}}>
                <div><p style={{fontSize:'11px',color:'rgba(255,255,255,0.5)',margin:'0 0 3px',fontWeight:'600',letterSpacing:'0.5px',textTransform:'uppercase'}}>Portofolio</p><p style={{fontSize:'22px',fontWeight:'800',color:'#fff',margin:'0 0 3px'}}>{fmtC(totPortVal)}</p><span style={{fontSize:'13px',color:totPortGain>=0?'#34D399':'#F87171',fontWeight:'700'}}>{totPortGain>=0?'▲':'▼'} {fmtC(Math.abs(totPortGain))} ({totPortGainPct.toFixed(2)}%)</span></div>
                <span style={{fontSize:'11px',color:'rgba(255,255,255,0.4)',background:'rgba(255,255,255,0.08)',borderRadius:'8px',padding:'4px 9px'}}>Detail →</span>
              </div>
              <div style={{display:'flex',gap:'6px',flexWrap:'wrap'}}>
                {portByType.slice(0,5).map(t=><span key={t.name} style={{fontSize:'11px',background:'rgba(255,255,255,0.08)',color:'rgba(255,255,255,0.7)',borderRadius:'20px',padding:'3px 9px',fontWeight:'600'}}>{t.icon} {fmtC(t.value)}</span>)}
              </div>
            </div>
          )}

          {/* Accounts */}
          {(data.accounts||[]).length>0?(
            <div style={{background:'linear-gradient(135deg,#161625,#1e1e35)',borderRadius:'16px',padding:'16px',marginBottom:'12px',border:'1px solid #252540'}}>
              <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:'10px'}}>
                <div><p style={{fontSize:'11px',color:'rgba(255,255,255,0.5)',margin:'0 0 2px',fontWeight:'600',textTransform:'uppercase'}}>Total Rekening</p><p style={{fontSize:'22px',fontWeight:'800',color:'#fff',margin:0}}>{fmtC(totAccBal)}</p></div>
                <button onClick={()=>setPage('rekening')} style={{background:'rgba(255,255,255,0.1)',border:'1px solid rgba(255,255,255,0.15)',borderRadius:'8px',padding:'6px 10px',color:'#fff',fontSize:'12px',cursor:'pointer',fontWeight:'700',fontFamily:'inherit'}}>Kelola →</button>
              </div>
              <div style={{display:'flex',gap:'8px',overflowX:'auto',paddingBottom:'4px'}}>
                {(data.accounts||[]).slice(0,4).map(acc=>{const b=getBank(acc.bankId);return(<div key={acc.id} style={{flexShrink:0,background:'rgba(255,255,255,0.07)',borderRadius:'10px',padding:'8px 12px',minWidth:'110px',border:'1px solid rgba(255,255,255,0.1)'}}><p style={{fontSize:'10px',color:'rgba(255,255,255,0.55)',margin:'0 0 3px',fontWeight:'600'}}>{b.emoji} {b.name}</p><p style={{fontSize:'13px',fontWeight:'800',color:'#fff',margin:0}}>{fmtC(acc.balance)}</p></div>)})}
              </div>
            </div>
          ):(
            <button onClick={()=>setPage('rekening')} style={{width:'100%',padding:'13px',background:th.card,border:`2px dashed ${th.cardBorder}`,borderRadius:'14px',marginBottom:'12px',cursor:'pointer',color:th.textMuted,fontSize:'14px',fontWeight:'600',display:'flex',alignItems:'center',justifyContent:'center',gap:'8px',fontFamily:'inherit'}}>🏦 Tambahkan rekening bank / dompet</button>
          )}

          {/* Quick actions */}
          <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:'10px',marginBottom:'14px'}}>
            <button onClick={()=>setModal('income')} style={{padding:'13px',background:'rgba(16,185,129,0.12)',color:'#10B981',border:'1.5px solid rgba(16,185,129,0.3)',borderRadius:'12px',fontSize:'14px',fontWeight:'800',cursor:'pointer',fontFamily:'inherit'}}>+ Pemasukan</button>
            <button onClick={()=>setModal('expense')} style={{padding:'13px',background:'rgba(239,68,68,0.1)',color:'#EF4444',border:'1.5px solid rgba(239,68,68,0.25)',borderRadius:'12px',fontSize:'14px',fontWeight:'800',cursor:'pointer',fontFamily:'inherit'}}>+ Pengeluaran</button>
          </div>

          {/* Trend */}
          <div style={s.card}>
            <h3 style={{fontSize:'15px',fontWeight:'700',margin:'0 0 14px',color:th.text}}>📈 Trend 7 Hari</h3>
            <ResponsiveContainer width="100%" height={150}><LineChart data={trendData}><CartesianGrid strokeDasharray="3 3" stroke={darkMode?'#1A1A30':'#F1F5F9'}/><XAxis dataKey="date" tick={{fontSize:10,fill:th.textMuted}}/><YAxis tick={{fontSize:10,fill:th.textMuted}} tickFormatter={v=>v>0?`${(v/1e6).toFixed(1)}jt`:'0'} width={38}/><Tooltip formatter={v=>fmtC(v)} contentStyle={{background:th.card,border:`1px solid ${th.cardBorder}`,borderRadius:'8px',color:th.text}}/><Line type="monotone" dataKey="pemasukan" stroke="#10B981" strokeWidth={2.5} dot={{r:3}} name="Pemasukan"/><Line type="monotone" dataKey="pengeluaran" stroke="#EF4444" strokeWidth={2.5} dot={{r:3}} name="Pengeluaran"/></LineChart></ResponsiveContainer>
            <div style={{display:'flex',gap:'16px',justifyContent:'center',marginTop:'8px'}}><span style={{fontSize:'12px',color:'#10B981',fontWeight:'700'}}>● Pemasukan</span><span style={{fontSize:'12px',color:'#EF4444',fontWeight:'700'}}>● Pengeluaran</span></div>
          </div>

          {inCat.length>0&&<div style={s.card}><h3 style={{fontSize:'15px',fontWeight:'700',margin:'0 0 8px',color:th.text}}>💰 Per Kategori</h3><ResponsiveContainer width="100%" height={150}><PieChart><Pie data={inCat} cx="50%" cy="50%" innerRadius={40} outerRadius={65} paddingAngle={3} dataKey="value">{inCat.map((_,i)=><Cell key={i} fill={PIE_COLORS[i%PIE_COLORS.length]}/>)}</Pie><Tooltip formatter={v=>fmtC(v)} contentStyle={{background:th.card,border:`1px solid ${th.cardBorder}`,borderRadius:'8px'}}/></PieChart></ResponsiveContainer></div>}

          {/* Recent Tx */}
          <div style={s.card}>
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:'12px'}}>
              <h3 style={{fontSize:'15px',fontWeight:'700',margin:0,color:th.text}}>Transaksi Terbaru</h3>
              <button onClick={()=>setPage('pendapatan')} style={{fontSize:'12px',color:'#6366F1',background:'none',border:'none',cursor:'pointer',fontWeight:'600',fontFamily:'inherit'}}>Lihat Semua →</button>
            </div>
            {(data.transactions||[]).length===0?<p style={{fontSize:'14px',color:th.textMuted,textAlign:'center',padding:'20px 0',margin:0}}>Belum ada transaksi.</p>
              :(data.transactions||[]).slice(0,5).map(t=>(<div key={t.id} style={{display:'flex',justifyContent:'space-between',alignItems:'center',padding:'10px 0',borderBottom:`1px solid ${th.divider}`}}><div style={{display:'flex',alignItems:'center',gap:'10px'}}><div style={{background:t.type==='income'?'rgba(16,185,129,0.15)':'rgba(239,68,68,0.12)',borderRadius:'10px',width:'36px',height:'36px',display:'flex',alignItems:'center',justifyContent:'center',fontSize:'15px',fontWeight:'800',color:t.type==='income'?'#10B981':'#EF4444'}}>{t.type==='income'?'↑':'↓'}</div><div><p style={{fontSize:'14px',fontWeight:'700',margin:0,color:th.text}}>{t.category}</p><p style={{fontSize:'12px',color:th.textMuted,margin:0}}>{t.note||fmtDate(t.date)}</p></div></div><span style={{fontSize:'14px',fontWeight:'800',color:t.type==='income'?'#10B981':'#EF4444'}}>{t.type==='income'?'+':'-'}{fmtC(t.amount)}</span></div>))}
          </div>

          {/* FAB */}
          <div style={{position:'fixed',bottom:'24px',right:'24px',display:'flex',flexDirection:'column',gap:'10px',zIndex:20}}>
            <button onClick={()=>setModal('expense')} style={{width:'48px',height:'48px',background:'rgba(239,68,68,0.9)',color:'#fff',border:'none',borderRadius:'50%',fontSize:'22px',cursor:'pointer',boxShadow:'0 4px 14px rgba(239,68,68,0.4)',fontWeight:'700',backdropFilter:'blur(8px)'}}>−</button>
            <button onClick={()=>setModal('income')} style={{width:'56px',height:'56px',background:'linear-gradient(135deg,#6366F1,#8B5CF6)',color:'#fff',border:'none',borderRadius:'50%',fontSize:'26px',cursor:'pointer',boxShadow:'0 4px 16px rgba(99,102,241,0.5)',fontWeight:'700'}}>+</button>
          </div>
        </>}

        {/* ═ REKENING ═ */}
        {page==='rekening'&&<RekPage data={data} s={s} fmtC={fmtC} totAccBal={totAccBal} setModal={setModal} editAccId={editAccId} setEditAccId={setEditAccId} delAcc={delAcc} updAccBal={updAccBal} getBank={getBank} th={th}/>}

        {/* ═ INVESTASI ═ */}
        {page==='investasi'&&<InvPage portData={portData} portByType={portByType} totPortVal={totPortVal} totPortGain={totPortGain} totPortGainPct={totPortGainPct} fmtC={fmtC} s={s} setModal={setModal} delInv={delInv} updInvPrice={updInvPrice} refreshAll={refreshAll} loadingP={loadingP} lastRefresh={lastRefresh} cryptoP={cryptoP} getIT={getIT} th={th}/>}

        {/* ═ PENDAPATAN ═ */}
        {page==='pendapatan'&&<>
          <PageHeader title="↑ Pendapatan" action={()=>setModal('income')} actionLabel="+ Tambah" actionColor="#10B981" th={th}/>
          <SummaryBanner val={totIn} label="Total Pemasukan" icon="💰" color="#10B981" fmtC={fmtC}/>
          {(data.transactions||[]).filter(t=>t.type==='income').length===0?<EmptyState icon="💰" text="Belum ada data pendapatan" th={th}/>:(data.transactions||[]).filter(t=>t.type==='income').map(t=>(<TxCard key={t.id} t={t} onDel={delTx} fmtC={fmtC} s={s} th={th}/>))}
        </>}

        {/* ═ PENGELUARAN ═ */}
        {page==='pengeluaran'&&<>
          <PageHeader title="↓ Pengeluaran" action={()=>setModal('expense')} actionLabel="+ Tambah" actionColor="#EF4444" th={th}/>
          <SummaryBanner val={totOut} label="Total Pengeluaran" icon="💸" color="#EF4444" fmtC={fmtC}/>
          {outCat.length>0&&<div style={s.card}><h3 style={{fontSize:'14px',fontWeight:'700',margin:'0 0 8px',color:th.text}}>Per Kategori</h3><ResponsiveContainer width="100%" height={140}><PieChart><Pie data={outCat} cx="50%" cy="50%" innerRadius={35} outerRadius={60} paddingAngle={3} dataKey="value">{outCat.map((_,i)=><Cell key={i} fill={PIE_COLORS[i%PIE_COLORS.length]}/>)}</Pie><Tooltip formatter={v=>fmtC(v)} contentStyle={{background:th.card,border:`1px solid ${th.cardBorder}`,borderRadius:'8px'}}/></PieChart></ResponsiveContainer></div>}
          {(data.transactions||[]).filter(t=>t.type==='expense').length===0?<EmptyState icon="💸" text="Belum ada data pengeluaran" th={th}/>:(data.transactions||[]).filter(t=>t.type==='expense').map(t=>(<TxCard key={t.id} t={t} onDel={delTx} fmtC={fmtC} s={s} th={th}/>))}
        </>}

        {/* ═ CICILAN ═ */}
        {page==='cicilan'&&<>
          <PageHeader title="📅 Cicilan" action={()=>setModal('installment')} actionLabel="+ Tambah" actionColor="#6366F1" th={th}/>
          <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:'10px',marginBottom:'14px'}}>
            <div style={{...s.card,padding:'14px'}}><p style={{fontSize:'11px',color:'#6366F1',margin:'0 0 4px',fontWeight:'700',textTransform:'uppercase'}}>Total</p><p style={{fontSize:'18px',fontWeight:'800',color:'#6366F1',margin:0}}>{fmtC(totInst)}</p></div>
            <div style={{...s.card,padding:'14px'}}><p style={{fontSize:'11px',color:'#F59E0B',margin:'0 0 4px',fontWeight:'700',textTransform:'uppercase'}}>Per Bulan</p><p style={{fontSize:'18px',fontWeight:'800',color:'#F59E0B',margin:0}}>{fmtC(mthInst)}</p></div>
          </div>
          {(data.installments||[]).length===0?<EmptyState icon="📅" text="Belum ada cicilan" th={th}/>:(data.installments||[]).map(inst=>{const pct=Math.round(((inst.totalMonths-inst.remainingMonths)/Math.max(inst.totalMonths,1))*100);return(<div key={inst.id} style={s.card}><div style={{display:'flex',justifyContent:'space-between',marginBottom:'10px'}}><p style={{fontSize:'15px',fontWeight:'700',margin:0,color:th.text}}>{inst.name}</p><Btn label="Hapus" onClick={()=>delInst(inst.id)} th={th}/></div><div style={{display:'flex',justifyContent:'space-between',fontSize:'13px',marginBottom:'10px',color:th.textSub}}><span>Total: <strong style={{color:th.text}}>{fmtC(inst.totalAmount)}</strong></span><span>/bln: <strong style={{color:'#EF4444'}}>{fmtC(inst.monthlyAmount)}</strong></span><span style={{color:th.textMuted}}>{inst.remainingMonths} bln lagi</span></div><div style={{background:th.divider,borderRadius:'6px',height:'7px',overflow:'hidden'}}><div style={{background:'linear-gradient(90deg,#6366F1,#8B5CF6)',height:'7px',borderRadius:'6px',width:`${pct}%`,transition:'width 0.5s'}}/></div><p style={{fontSize:'11px',color:th.textMuted,margin:'5px 0 0',textAlign:'right'}}>{pct}% terbayar</p></div>)})}
        </>}

        {/* ═ HUTANG ═ */}
        {page==='hutang'&&<>
          <PageHeader title="💳 Hutang & Piutang" action={()=>setModal('debt')} actionLabel="+ Tambah" actionColor="#6366F1" th={th}/>
          <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:'10px',marginBottom:'14px'}}>
            <div style={{...s.card,padding:'14px'}}><p style={{fontSize:'11px',color:'#EF4444',margin:'0 0 4px',fontWeight:'700'}}>HUTANG SAYA</p><p style={{fontSize:'18px',fontWeight:'800',color:'#EF4444',margin:0}}>{fmtC(totDebt)}</p></div>
            <div style={{...s.card,padding:'14px'}}><p style={{fontSize:'11px',color:'#10B981',margin:'0 0 4px',fontWeight:'700'}}>PIUTANG SAYA</p><p style={{fontSize:'18px',fontWeight:'800',color:'#10B981',margin:0}}>{fmtC(totRec)}</p></div>
          </div>
          {(data.debts||[]).length===0?<EmptyState icon="💳" text="Belum ada data hutang/piutang" th={th}/>:(data.debts||[]).map(d=>(<div key={d.id} style={{...s.card,border:`1.5px solid ${d.type==='hutang'?'rgba(239,68,68,0.3)':'rgba(16,185,129,0.3)'}`}}><div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:'8px'}}><span style={{fontSize:'11px',padding:'3px 10px',borderRadius:'20px',background:d.type==='hutang'?'rgba(239,68,68,0.12)':'rgba(16,185,129,0.12)',color:d.type==='hutang'?'#EF4444':'#10B981',fontWeight:'800'}}>{d.type==='hutang'?'HUTANG':'PIUTANG'}</span><Btn label="Hapus" onClick={()=>delDebt(d.id)} th={th}/></div><p style={{fontSize:'15px',fontWeight:'700',margin:'0 0 4px',color:th.text}}>{d.name}</p><p style={{fontSize:'20px',fontWeight:'800',color:d.type==='hutang'?'#EF4444':'#10B981',margin:'0 0 4px'}}>{fmtC(d.amount)}</p>{d.note&&<p style={{fontSize:'13px',color:th.textSub,margin:'0 0 2px'}}>{d.note}</p>}{d.dueDate&&<p style={{fontSize:'12px',color:th.textMuted,margin:0}}>Jatuh tempo: {fmtDate(d.dueDate)}</p>}</div>))}
        </>}

        {/* ═ GOAL ═ */}
        {page==='goal'&&<>
          <PageHeader title="🎯 Goal Impian" action={()=>setModal('goal')} actionLabel="+ Tambah" actionColor="#8B5CF6" th={th}/>
          {(data.goals||[]).length===0?<EmptyState icon="🎯" text="Tambahkan goal impian kamu!" th={th}/>:(data.goals||[]).map(g=>{const pct=g.targetAmount>0?Math.min(100,Math.round((g.currentAmount/g.targetAmount)*100)):0;return(<div key={g.id} style={s.card}><div style={{display:'flex',justifyContent:'space-between',marginBottom:'10px'}}><p style={{fontSize:'16px',fontWeight:'700',margin:0,color:th.text}}>{g.name}</p><Btn label="Hapus" onClick={()=>delGoal(g.id)} th={th}/></div><div style={{display:'flex',justifyContent:'space-between',fontSize:'13px',color:th.textSub,marginBottom:'10px'}}><span>Terkumpul: <strong style={{color:'#8B5CF6'}}>{fmtC(g.currentAmount)}</strong></span><span>Target: <strong style={{color:th.text}}>{fmtC(g.targetAmount)}</strong></span></div><div style={{background:th.divider,borderRadius:'8px',height:'10px',overflow:'hidden',marginBottom:'6px'}}><div style={{background:'linear-gradient(90deg,#8B5CF6,#EC4899)',height:'10px',borderRadius:'8px',width:`${pct}%`,transition:'width 0.5s'}}/></div><div style={{display:'flex',justifyContent:'space-between',fontSize:'12px'}}><span style={{color:'#8B5CF6',fontWeight:'700'}}>{pct}% tercapai</span>{g.deadline&&<span style={{color:th.textMuted}}>Target: {fmtDate(g.deadline)}</span>}</div></div>)})}
        </>}

        {/* ═ AI ═ */}
        {page==='ai'&&<>
          <div style={{display:'flex',alignItems:'center',gap:'12px',marginBottom:'16px'}}>
            <div style={{width:'44px',height:'44px',borderRadius:'14px',background:'linear-gradient(135deg,#6366F1,#8B5CF6)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:'22px'}}>✦</div>
            <div><h1 style={{fontSize:'20px',fontWeight:'800',margin:0,color:th.text}}>Asisten AI</h1><p style={{fontSize:'12px',color:th.textMuted,margin:0}}>Powered by Claude · Analisis Keuangan</p></div>
          </div>
          <div style={{...s.card,padding:0,overflow:'hidden',marginBottom:'12px'}}>
            <div style={{padding:'16px',maxHeight:'380px',overflowY:'auto',display:'flex',flexDirection:'column',gap:'10px'}}>
              {aiMsgs.map((m,i)=>(<div key={i} style={{display:'flex',justifyContent:m.role==='user'?'flex-end':'flex-start'}}>{m.role==='assistant'&&<div style={{width:'28px',height:'28px',borderRadius:'50%',background:'linear-gradient(135deg,#6366F1,#8B5CF6)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:'14px',marginRight:'7px',flexShrink:0}}>✦</div>}<div style={{maxWidth:'82%',padding:'10px 14px',borderRadius:m.role==='user'?'16px 16px 4px 16px':'16px 16px 16px 4px',background:m.role==='user'?'linear-gradient(135deg,#6366F1,#8B5CF6)':th.card,color:m.role==='user'?'#fff':th.text,fontSize:'14px',lineHeight:'1.55',border:m.role==='assistant'?`1px solid ${th.cardBorder}`:'none',whiteSpace:'pre-wrap'}}>{m.content}</div></div>))}
              {aiLoad&&<div style={{display:'flex',justifyContent:'flex-start',alignItems:'center',gap:'8px'}}><div style={{width:'28px',height:'28px',borderRadius:'50%',background:'linear-gradient(135deg,#6366F1,#8B5CF6)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:'14px'}}>✦</div><div style={{background:th.card,border:`1px solid ${th.cardBorder}`,borderRadius:'16px 16px 16px 4px',padding:'10px 14px',fontSize:'13px',color:th.textMuted}}>Sedang menganalisis...</div></div>}
            </div>
            <div style={{borderTop:`1px solid ${th.cardBorder}`,padding:'12px',display:'flex',gap:'8px'}}>
              <input value={aiInput} onChange={e=>setAiInput(e.target.value)} onKeyDown={e=>e.key==='Enter'&&sendAI()} placeholder="Tanyakan tentang keuangan..." style={{...s.input,marginBottom:0,flex:1}}/>
              <button onClick={sendAI} disabled={aiLoad} style={{padding:'10px 16px',background:aiLoad?th.cardBorder:'linear-gradient(135deg,#6366F1,#8B5CF6)',color:'#fff',border:'none',borderRadius:'10px',fontSize:'14px',cursor:aiLoad?'not-allowed':'pointer',fontWeight:'700',fontFamily:'inherit'}}>Kirim</button>
            </div>
          </div>
          <div style={{display:'flex',gap:'8px',flexWrap:'wrap'}}>
            {['Analisis keuangan saya','Tips hemat bulanan','Cara investasi pemula','Kondisi saldo saya'].map(q=>(
              <button key={q} onClick={()=>setAiInput(q)} style={{padding:'7px 12px',background:th.card,color:'#6366F1',border:`1px solid ${th.cardBorder}`,borderRadius:'20px',fontSize:'12px',cursor:'pointer',fontWeight:'700',fontFamily:'inherit'}}>{q}</button>
            ))}
          </div>
        </>}

        {/* ═ PENGATURAN ═ */}
        {page==='pengaturan'&&<SettingsPage darkMode={darkMode} setDarkMode={setDarkMode} language={language} setLanguage={setLanguage} userName={userName} setUserName={setUserName} userAvatar={userAvatar} setUserAvatar={setUserAvatar} userEmail={userEmail} setUserEmail={setUserEmail} pin={pin} setPin={setPin} notifBudget={notifBudget} setNotifBudget={setNotifBudget} notifGoal={notifGoal} setNotifGoal={setNotifGoal} notifDebt={notifDebt} setNotifDebt={setNotifDebt} autoRefresh={autoRefresh} setAutoRefresh={setAutoRefresh} joinDate={joinDate} data={data} setData={setData} currency={currency} setCurrency={setCurrency} setShowCurrencyModal={setShowCurrencyModal} handleLogout={handleLogout} setWsModal={setWsModal} workspaces={workspaces} th={th} t={t} s={s}/>}

      </div>{/* end pages */}

      {/* ══ WORKSPACE MODAL ══ */}
      {wsModal&&<WorkspaceModal workspaces={workspaces} activeWsId={activeWsId} wsData={wsData} switchWorkspace={switchWorkspace} addWorkspace={addWorkspace} renameWorkspace={renameWorkspace} deleteWorkspace={deleteWorkspace} onClose={()=>setWsModal(false)} th={th} fmtC={fmtC}/>}

      {/* ══ CURRENCY MODAL ══ */}
      {showCurrencyModal&&(
        <div style={{position:'fixed',inset:0,background:'rgba(0,0,0,0.6)',zIndex:200,display:'flex',alignItems:'flex-end',backdropFilter:'blur(4px)'}}>
          <div style={{background:th.sidebar,borderRadius:'20px 20px 0 0',width:'100%',padding:'20px 16px',maxHeight:'80vh',overflowY:'auto',border:'1px solid #252540'}}>
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:'14px'}}>
              <h2 style={{fontSize:'18px',fontWeight:'800',margin:0,color:'#fff'}}>🌍 Pilih Mata Uang</h2>
              <button onClick={()=>setShowCurrencyModal(false)} style={{background:'#1E1E35',border:'1px solid #252540',borderRadius:'50%',width:'34px',height:'34px',fontSize:'16px',cursor:'pointer',color:'#fff'}}>✕</button>
            </div>
            <div style={{background:'#161625',border:'1px solid #252540',borderRadius:'10px',padding:'10px 14px',marginBottom:'14px',display:'flex',alignItems:'center',gap:'8px'}}>
              <span style={{color:'#6366F1'}}>⚡</span>
              <span style={{fontSize:'12px',color:'#94A3B8',flex:1}}>Kurs realtime dari ExchangeRate-API</span>
              <button onClick={fetchRates} style={{padding:'4px 10px',background:'#6366F1',color:'#fff',border:'none',borderRadius:'6px',fontSize:'11px',cursor:'pointer',fontWeight:'700',fontFamily:'inherit'}}>Refresh</button>
            </div>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:'8px'}}>
              {CURRENCIES.map(c=>(
                <button key={c.code} onClick={()=>{setCurrency(c.code);setShowCurrencyModal(false)}} style={{padding:'12px',border:`2px solid ${currency===c.code?'#6366F1':'#252540'}`,borderRadius:'12px',background:currency===c.code?'rgba(99,102,241,0.15)':'#161625',cursor:'pointer',textAlign:'left',fontFamily:'inherit'}}>
                  <div style={{display:'flex',alignItems:'center',gap:'8px',marginBottom:'4px'}}><span style={{fontSize:'18px'}}>{c.flag}</span><span style={{fontSize:'13px',fontWeight:'800',color:currency===c.code?'#A5B4FC':'#fff'}}>{c.code}</span></div>
                  <p style={{fontSize:'11px',color:'#64748B',margin:'0 0 2px'}}>{c.name}</p>
                  <p style={{fontSize:'10px',color:'#475569',margin:0}}>1 IDR = {(xRates[c.code]||0).toFixed(5)} {c.code}</p>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ══ MAIN MODAL ══ */}
      {modal&&(
        <div style={{position:'fixed',inset:0,background:'rgba(0,0,0,0.6)',zIndex:100,display:'flex',alignItems:'flex-end',backdropFilter:'blur(4px)'}}>
          <div style={{background:th.card,borderRadius:'20px 20px 0 0',width:'100%',padding:'20px 16px',maxHeight:'92vh',overflowY:'auto',border:`1px solid ${th.cardBorder}`}}>
            <AddModal type={modal} s={s} th={th} onClose={()=>setModal(null)} onSave={d=>{
              if(modal==='income') addTx({...d,type:'income'})
              else if(modal==='expense') addTx({...d,type:'expense'})
              else if(modal==='installment') addInst(d)
              else if(modal==='debt') addDebt(d)
              else if(modal==='goal') addGoal(d)
              else if(modal==='account') addAcc(d)
              else if(modal==='investment') addInv(d)
              setModal(null)
            }}/>
          </div>
        </div>
      )}
    </div>
  )
}

/* ══════════════ WORKSPACE MODAL ══════════════ */
function WorkspaceModal({workspaces,activeWsId,wsData,switchWorkspace,addWorkspace,renameWorkspace,deleteWorkspace,onClose,th,fmtC}){
  const [mode,setMode]=useState('list') // 'list'|'add'|'edit'
  const [editWs,setEditWs]=useState(null)
  const [form,setForm]=useState({name:'',icon:'👤',color:'#6366F1'})
  const [customName,setCustomName]=useState('')

  const handleAdd=()=>{
    if(!form.name.trim())return alert('Masukkan nama workspace!')
    addWorkspace({name:form.name.trim(),icon:form.icon,color:form.color})
    setMode('list')
  }
  const handleEdit=()=>{
    if(!form.name.trim())return
    renameWorkspace(editWs.id,form.name.trim(),form.icon,form.color)
    setMode('list')
  }

  const WsColors=['#6366F1','#10B981','#F59E0B','#EF4444','#8B5CF6','#06B6D4','#F97316','#EC4899','#14B8A6','#3B82F6']

  return(
    <div style={{position:'fixed',inset:0,background:'rgba(0,0,0,0.65)',zIndex:200,display:'flex',alignItems:'flex-end',backdropFilter:'blur(5px)'}}>
      <div style={{background:th.sidebar,borderRadius:'24px 24px 0 0',width:'100%',padding:'20px 16px',maxHeight:'88vh',overflowY:'auto',border:'1px solid #252540'}}>
        <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:'18px'}}>
          <h2 style={{fontSize:'18px',fontWeight:'800',margin:0,color:'#fff'}}>
            {mode==='list'?'🗂️ Workspace':mode==='add'?'✨ Buat Workspace':'✏️ Edit Workspace'}
          </h2>
          <button onClick={onClose} style={{background:'#1E1E35',border:'1px solid #252540',borderRadius:'50%',width:'34px',height:'34px',fontSize:'16px',cursor:'pointer',color:'#fff',fontFamily:'inherit'}}>✕</button>
        </div>

        {mode==='list'&&<>
          <p style={{fontSize:'13px',color:'#64748B',marginBottom:'14px'}}>Pilih atau kelola workspace keuanganmu. Setiap workspace memiliki data terpisah.</p>

          {/* Workspace List */}
          <div style={{display:'flex',flexDirection:'column',gap:'8px',marginBottom:'14px'}}>
            {workspaces.map(ws=>{
              const wdata=wsData[ws.id]||{transactions:[],accounts:[]}
              const totTx=(wdata.transactions||[]).length
              const totAcc=(wdata.accounts||[]).reduce((s,a)=>s+(a.balance||0),0)
              const active=ws.id===activeWsId
              return(
                <div key={ws.id} style={{background:active?'rgba(99,102,241,0.12)':'#161625',border:`1.5px solid ${active?'#6366F1':'#252540'}`,borderRadius:'14px',padding:'14px',display:'flex',alignItems:'center',gap:'12px',transition:'all 0.15s'}}>
                  <div onClick={()=>switchWorkspace(ws.id)} style={{flex:1,display:'flex',alignItems:'center',gap:'12px',cursor:'pointer'}}>
                    <div style={{width:'44px',height:'44px',borderRadius:'12px',background:ws.color+'25',display:'flex',alignItems:'center',justifyContent:'center',fontSize:'22px',border:`1px solid ${ws.color}40`}}>{ws.icon}</div>
                    <div style={{flex:1,overflow:'hidden'}}>
                      <div style={{display:'flex',alignItems:'center',gap:'8px',marginBottom:'3px'}}>
                        <p style={{fontSize:'15px',fontWeight:'800',color:'#fff',margin:0,whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>{ws.name}</p>
                        {active&&<span style={{fontSize:'10px',background:'#6366F1',color:'#fff',borderRadius:'20px',padding:'2px 8px',fontWeight:'700',flexShrink:0}}>AKTIF</span>}
                      </div>
                      <p style={{fontSize:'12px',color:'#475569',margin:0}}>{totTx} transaksi · Saldo: {fmtC(totAcc)}</p>
                    </div>
                  </div>
                  <div style={{display:'flex',gap:'6px',flexShrink:0}}>
                    <button onClick={()=>{setEditWs(ws);setForm({name:ws.name,icon:ws.icon,color:ws.color});setMode('edit')}} style={{background:'rgba(255,255,255,0.07)',border:'1px solid #252540',borderRadius:'8px',padding:'6px 10px',color:'#94A3B8',fontSize:'12px',cursor:'pointer',fontFamily:'inherit'}}>✏️</button>
                    {workspaces.length>1&&<button onClick={()=>{if(window.confirm(`Hapus workspace "${ws.name}"? Data akan hilang permanen.`))deleteWorkspace(ws.id)}} style={{background:'rgba(239,68,68,0.1)',border:'1px solid rgba(239,68,68,0.2)',borderRadius:'8px',padding:'6px 10px',color:'#F87171',fontSize:'12px',cursor:'pointer',fontFamily:'inherit'}}>🗑️</button>}
                  </div>
                </div>
              )
            })}
          </div>

          {/* Add new */}
          <button onClick={()=>{setForm({name:'',icon:'👤',color:'#6366F1'});setMode('add')}} style={{width:'100%',padding:'13px',background:'rgba(99,102,241,0.12)',color:'#A5B4FC',border:'1.5px dashed rgba(99,102,241,0.4)',borderRadius:'13px',fontSize:'14px',fontWeight:'700',cursor:'pointer',display:'flex',alignItems:'center',justifyContent:'center',gap:'8px',fontFamily:'inherit'}}>
            ✨ Buat Workspace Baru
          </button>
        </>}

        {(mode==='add'||mode==='edit')&&<>
          {/* Preset Icons */}
          <p style={{fontSize:'13px',fontWeight:'600',color:'#94A3B8',marginBottom:'10px'}}>Pilih template:</p>
          <div style={{display:'flex',gap:'8px',flexWrap:'wrap',marginBottom:'16px'}}>
            {WS_PRESETS.map(p=>(
              <button key={p.name} onClick={()=>setForm(f=>({...f,name:p.name,icon:p.icon,color:p.color}))} style={{padding:'8px 12px',border:`1.5px solid ${form.name===p.name?p.color:'#252540'}`,borderRadius:'10px',background:form.name===p.name?p.color+'20':'#161625',cursor:'pointer',textAlign:'center',fontFamily:'inherit'}}>
                <div style={{fontSize:'18px',marginBottom:'3px'}}>{p.icon}</div>
                <div style={{fontSize:'11px',fontWeight:'700',color:form.name===p.name?p.color:'#64748B'}}>{p.name}</div>
              </button>
            ))}
          </div>

          <p style={{fontSize:'13px',fontWeight:'600',color:'#94A3B8',marginBottom:'8px'}}>Nama workspace:</p>
          <input value={form.name} onChange={e=>setForm(f=>({...f,name:e.target.value}))} placeholder="cth: Dompet Pribadi, Bisnis Online..." maxLength={30} style={{width:'100%',padding:'12px 14px',border:'1.5px solid #252540',borderRadius:'10px',fontSize:'15px',background:'#161625',color:'#fff',outline:'none',marginBottom:'14px',fontFamily:'inherit',boxSizing:'border-box'}}/>

          <p style={{fontSize:'13px',fontWeight:'600',color:'#94A3B8',marginBottom:'8px'}}>Pilih warna:</p>
          <div style={{display:'flex',gap:'8px',flexWrap:'wrap',marginBottom:'20px'}}>
            {WsColors.map(c=>(
              <button key={c} onClick={()=>setForm(f=>({...f,color:c}))} style={{width:'32px',height:'32px',borderRadius:'50%',background:c,border:form.color===c?`3px solid #fff`:'3px solid transparent',cursor:'pointer',boxShadow:form.color===c?`0 0 0 2px ${c}`:'none',transition:'all 0.15s'}}/>
            ))}
          </div>

          <div style={{display:'flex',gap:'10px'}}>
            <button onClick={()=>setMode('list')} style={{flex:1,padding:'12px',background:'#1E1E35',color:'#94A3B8',border:'1px solid #252540',borderRadius:'11px',fontSize:'14px',fontWeight:'700',cursor:'pointer',fontFamily:'inherit'}}>Batal</button>
            <button onClick={mode==='add'?handleAdd:handleEdit} style={{flex:2,padding:'12px',background:`linear-gradient(135deg,${form.color},${form.color}CC)`,color:'#fff',border:'none',borderRadius:'11px',fontSize:'14px',fontWeight:'700',cursor:'pointer',fontFamily:'inherit'}}>
              {mode==='add'?'✨ Buat Workspace':'💾 Simpan'}
            </button>
          </div>
        </>}
      </div>
    </div>
  )
}

/* ══════════════ SUB-PAGES ══════════════ */
function RekPage({data,s,fmtC,totAccBal,setModal,editAccId,setEditAccId,delAcc,updAccBal,getBank,th}){
  return<>
    <PageHeader title="🏦 Rekening & Dompet" action={()=>setModal('account')} actionLabel="+ Tambah" actionColor="#1E293B" th={th}/>
    <div style={{background:'linear-gradient(135deg,#0D0D1A,#1a1a3e)',borderRadius:'16px',padding:'16px',marginBottom:'14px',border:'1px solid #252540'}}>
      <p style={{fontSize:'11px',color:'rgba(255,255,255,0.5)',margin:'0 0 4px',fontWeight:'600',textTransform:'uppercase'}}>Total Aset</p>
      <p style={{fontSize:'28px',fontWeight:'800',color:'#fff',margin:'0 0 4px'}}>{fmtC(totAccBal)}</p>
      <p style={{fontSize:'12px',color:'rgba(255,255,255,0.4)',margin:0}}>{(data.accounts||[]).length} rekening</p>
    </div>
    <div style={{background:'rgba(245,158,11,0.1)',border:'1.5px solid rgba(245,158,11,0.25)',borderRadius:'12px',padding:'11px 14px',marginBottom:'14px',display:'flex',gap:'10px'}}>
      <span>⚡</span><div><p style={{fontSize:'12px',fontWeight:'700',color:'#F59E0B',margin:'0 0 2px'}}>Sinkronisasi Realtime</p><p style={{fontSize:'12px',color:'#D97706',margin:0,lineHeight:'1.5'}}>Untuk saldo realtime perlu Open Banking API (Ayoconnect/BI-SNAP). Untuk sekarang update saldo manual.</p></div>
    </div>
    {(data.accounts||[]).length===0?<EmptyState icon="🏦" text="Belum ada rekening" th={th}/>:(data.accounts||[]).map(acc=>{const b=getBank(acc.bankId),isE=editAccId===acc.id;return(
      <div key={acc.id} style={{background:th.card,borderRadius:'14px',border:`1.5px solid ${b.color}30`,marginBottom:'12px',overflow:'hidden'}}>
        <div style={{background:b.bg,padding:'13px 16px',display:'flex',alignItems:'center',gap:'12px'}}>
          <div style={{width:'40px',height:'40px',borderRadius:'10px',background:b.color,display:'flex',alignItems:'center',justifyContent:'center',fontSize:'18px',flexShrink:0}}>{b.emoji}</div>
          <div style={{flex:1}}><p style={{fontSize:'15px',fontWeight:'800',color:'#1E293B',margin:'0 0 2px'}}>{acc.name}</p><p style={{fontSize:'12px',fontWeight:'700',color:b.color,margin:0}}>{b.name}</p></div>
          <Btn label="Hapus" onClick={()=>delAcc(acc.id)} th={th}/>
        </div>
        <div style={{padding:'14px 16px'}}>
          {acc.accountNumber&&<p style={{fontSize:'12px',color:'#94A3B8',margin:'0 0 10px',fontFamily:'monospace',letterSpacing:'1px'}}>•••• •••• {acc.accountNumber.slice(-4)}</p>}
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:'10px'}}>
            <div><p style={{fontSize:'11px',color:'#94A3B8',margin:'0 0 2px',fontWeight:'600',textTransform:'uppercase'}}>Saldo</p>
              {isE?<EditInline current={acc.balance} onSave={v=>{updAccBal(acc.id,v);setEditAccId(null)}} onCancel={()=>setEditAccId(null)}/>
                :<p style={{fontSize:'22px',fontWeight:'800',color:th.text,margin:0}}>{fmtC(acc.balance)}</p>}
            </div>
            {!isE&&<button onClick={()=>setEditAccId(acc.id)} style={{background:'rgba(99,102,241,0.1)',color:'#6366F1',border:'1px solid rgba(99,102,241,0.25)',borderRadius:'8px',padding:'7px 14px',fontSize:'13px',cursor:'pointer',fontWeight:'700',fontFamily:'inherit'}}>✏️ Update</button>}
          </div>
          <p style={{fontSize:'11px',color:'#94A3B8',margin:0}}>Diperbarui: {acc.lastUpdated?new Date(acc.lastUpdated).toLocaleString('id-ID',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):'-'}</p>
        </div>
      </div>
    )})}
    {(data.accounts||[]).length>1&&(()=>{const tot=totAccBal||1;return(<div style={s.card}><h3 style={{fontSize:'14px',fontWeight:'700',margin:'0 0 12px',color:th.text}}>Distribusi Saldo</h3><div style={{display:'flex',height:'10px',borderRadius:'8px',overflow:'hidden',marginBottom:'12px',gap:'2px'}}>{(data.accounts||[]).map(a=>{const b=getBank(a.bankId);const p=Math.round(((a.balance||0)/tot)*100);return p>0?<div key={a.id} style={{flex:p,background:b.color,borderRadius:'2px'}}/>:null})}</div>{(data.accounts||[]).map(a=>{const b=getBank(a.bankId);const p=Math.round(((a.balance||0)/tot)*100);return(<div key={a.id} style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:'7px'}}><div style={{display:'flex',alignItems:'center',gap:'7px'}}><div style={{width:'10px',height:'10px',borderRadius:'3px',background:b.color}}/><span style={{fontSize:'13px',color:th.text,fontWeight:'600'}}>{a.name}</span></div><div><span style={{fontSize:'13px',fontWeight:'700',color:th.text}}>{fmtC(a.balance)}</span><span style={{fontSize:'11px',color:th.textMuted,marginLeft:'6px'}}>{p}%</span></div></div>)})}</div>)})()}
  </>
}

function InvPage({portData,portByType,totPortVal,totPortGain,totPortGainPct,fmtC,s,setModal,delInv,updInvPrice,refreshAll,loadingP,lastRefresh,cryptoP,getIT,th}){
  const [editId,setEditId]=useState(null)
  return<>
    <PageHeader title="📈 Investasi" action={()=>setModal('investment')} actionLabel="+ Tambah" actionColor="#0F172A" th={th}/>
    <div style={{background:'linear-gradient(135deg,#0F172A,#1a1a3e)',borderRadius:'16px',padding:'16px',marginBottom:'14px',border:'1px solid #252540'}}>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:'10px'}}>
        <div><p style={{fontSize:'11px',color:'rgba(255,255,255,0.5)',margin:'0 0 4px',fontWeight:'600',textTransform:'uppercase'}}>Nilai Portofolio</p><p style={{fontSize:'26px',fontWeight:'800',color:'#fff',margin:'0 0 4px'}}>{fmtC(totPortVal)}</p><span style={{fontSize:'13px',color:totPortGain>=0?'#34D399':'#F87171',fontWeight:'700'}}>{totPortGain>=0?'▲':'▼'} {fmtC(Math.abs(totPortGain))} ({totPortGainPct.toFixed(2)}%)</span></div>
        <button onClick={refreshAll} disabled={loadingP} style={{padding:'7px 12px',background:'rgba(255,255,255,0.1)',color:'#fff',border:'1px solid rgba(255,255,255,0.15)',borderRadius:'8px',fontSize:'12px',cursor:'pointer',fontWeight:'700',fontFamily:'inherit'}}>{loadingP?'⟳':'⟳ Update'}</button>
      </div>
      {lastRefresh&&<p style={{fontSize:'10px',color:'rgba(255,255,255,0.35)',margin:'0 0 10px'}}>{new Date(lastRefresh).toLocaleString('id-ID',{hour:'2-digit',minute:'2-digit'})}</p>}
      {portByType.length>0&&<><div style={{display:'flex',height:'6px',borderRadius:'6px',overflow:'hidden',gap:'2px',marginBottom:'8px'}}>{portByType.map(t=><div key={t.name} style={{flex:t.value,background:t.color,borderRadius:'2px'}}/>)}</div><div style={{display:'flex',gap:'10px',flexWrap:'wrap'}}>{portByType.map(t=><span key={t.name} style={{fontSize:'11px',color:'rgba(255,255,255,0.6)',display:'flex',alignItems:'center',gap:'4px',fontWeight:'600'}}><span style={{width:'7px',height:'7px',borderRadius:'2px',background:t.color,display:'inline-block'}}></span>{t.icon} {totPortVal>0?Math.round((t.value/totPortVal)*100):0}%</span>)}</div></>}
    </div>
    {portData.length===0?<EmptyState icon="📈" text="Belum ada aset investasi" th={th}/>:portData.map(inv=>{const tp=getIT(inv.type),isE=editId===inv.id,isLive=inv.type==='crypto'&&cryptoP[inv.symbol.toUpperCase()];return(
      <div key={inv.id} style={{...s.card,overflow:'hidden'}}>
        <div style={{background:`${tp.color}15`,padding:'12px 16px',display:'flex',alignItems:'center',gap:'12px',marginBottom:'12px',margin:'-16px -16px 12px'}}>
          <div style={{width:'38px',height:'38px',borderRadius:'10px',background:tp.color,display:'flex',alignItems:'center',justifyContent:'center',fontSize:'17px',flexShrink:0}}>{tp.icon}</div>
          <div style={{flex:1}}><div style={{display:'flex',alignItems:'center',gap:'7px'}}><p style={{fontSize:'15px',fontWeight:'800',color:th.text,margin:0}}>{inv.symbol}</p>{isLive&&<span style={{fontSize:'10px',background:'rgba(16,185,129,0.15)',color:'#10B981',borderRadius:'20px',padding:'2px 7px',fontWeight:'700'}}>🔴 Live</span>}{inv.change24h!==0&&<span style={{fontSize:'11px',color:inv.change24h>0?'#10B981':'#EF4444',fontWeight:'700'}}>{inv.change24h>0?'▲':'▼'}{Math.abs(inv.change24h).toFixed(2)}%</span>}</div><p style={{fontSize:'12px',color:th.textMuted,margin:0}}>{inv.name} · {tp.label}</p></div>
          <Btn label="Hapus" onClick={()=>delInv(inv.id)} th={th}/>
        </div>
        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr',gap:'10px',marginBottom:'12px'}}>
          <div><p style={{fontSize:'10px',color:th.textMuted,margin:'0 0 2px',fontWeight:'600',textTransform:'uppercase'}}>Harga</p>{isE?<EditInline current={inv.curPriceIDR||inv.buyPriceIDR} onSave={v=>{updInvPrice(inv.id,v);setEditId(null)}} onCancel={()=>setEditId(null)}/>:<p style={{fontSize:'14px',fontWeight:'800',color:th.text,margin:0}}>{fmtC(inv.cp)}</p>}</div>
          <div><p style={{fontSize:'10px',color:th.textMuted,margin:'0 0 2px',fontWeight:'600',textTransform:'uppercase'}}>Qty</p><p style={{fontSize:'14px',fontWeight:'700',color:th.text,margin:0}}>{inv.quantity} {inv.unit}</p></div>
          <div><p style={{fontSize:'10px',color:th.textMuted,margin:'0 0 2px',fontWeight:'600',textTransform:'uppercase'}}>Nilai</p><p style={{fontSize:'14px',fontWeight:'800',color:th.text,margin:0}}>{fmtC(inv.cv)}</p></div>
        </div>
        <div style={{background:th.divider,borderRadius:'10px',padding:'10px 12px',display:'flex',justifyContent:'space-between',alignItems:'center'}}>
          <div><p style={{fontSize:'10px',color:th.textMuted,margin:'0 0 2px',fontWeight:'600',textTransform:'uppercase'}}>Gain / Loss</p><p style={{fontSize:'15px',fontWeight:'800',color:inv.gain>=0?'#10B981':'#EF4444',margin:0}}>{inv.gain>=0?'+':''}{fmtC(inv.gain)} <span style={{fontSize:'12px'}}>({inv.gainPct.toFixed(2)}%)</span></p></div>
          {!isE&&!isLive&&<button onClick={()=>setEditId(inv.id)} style={{background:'rgba(99,102,241,0.1)',color:'#6366F1',border:'1px solid rgba(99,102,241,0.25)',borderRadius:'8px',padding:'6px 12px',fontSize:'12px',cursor:'pointer',fontWeight:'700',fontFamily:'inherit'}}>✏️ Update</button>}
        </div>
      </div>
    )})}
    {portByType.length>0&&<div style={s.card}><h3 style={{fontSize:'14px',fontWeight:'700',margin:'0 0 12px',color:th.text}}>Alokasi Aset</h3><ResponsiveContainer width="100%" height={170}><PieChart><Pie data={portByType} cx="50%" cy="50%" innerRadius={45} outerRadius={75} paddingAngle={3} dataKey="value">{portByType.map((t,i)=><Cell key={i} fill={t.color}/>)}</Pie><Tooltip formatter={v=>fmtC(v)} contentStyle={{background:th.card,border:`1px solid ${th.cardBorder}`,borderRadius:'8px'}}/></PieChart></ResponsiveContainer><div style={{display:'flex',flexWrap:'wrap',gap:'8px',justifyContent:'center'}}>{portByType.map((t,i)=><span key={i} style={{fontSize:'12px',display:'flex',alignItems:'center',gap:'4px',color:th.text,fontWeight:'600'}}><span style={{width:'9px',height:'9px',borderRadius:'3px',background:t.color,display:'inline-block'}}></span>{t.icon} {t.name.split(' ')[0]}</span>)}</div></div>}
  </>
}

/* ══════════════ ADD MODAL ══════════════ */
function AddModal({type,s,th,onClose,onSave}){
  const [f,setF]=useState({amount:'',category:'',note:'',date:today(),name:'',monthlyAmount:'',totalAmount:'',debtType:'hutang',targetAmount:'',currentAmount:'0',deadline:'',dueDate:'',bankId:'bca',balance:'',accountNumber:'',investType:'crypto',symbol:'BTC',investName:'Bitcoin',quantity:'',buyPrice:'',curPriceIDR:'',unit:'unit'})
  const upd=(k,v)=>setF(p=>({...p,[k]:v}))
  const parse=v=>parseFloat(String(v).replace(/[^0-9.]/g,''))||0
  const titles={income:'+ Pemasukan',expense:'+ Pengeluaran',installment:'+ Cicilan',debt:'+ Hutang / Piutang',goal:'+ Goal Impian',account:'+ Rekening / Dompet',investment:'+ Investasi'}
  const accents={income:'#10B981',expense:'#EF4444',installment:'#6366F1',debt:'#F59E0B',goal:'#8B5CF6',account:'#1E293B',investment:'#0F172A'}

  const save=()=>{
    if(type==='income'||type==='expense'){if(!f.amount||!f.category)return alert('Isi jumlah dan kategori!');onSave({amount:parse(f.amount),category:f.category,note:f.note,date:f.date})}
    else if(type==='installment'){if(!f.name||!f.totalAmount||!f.monthlyAmount)return alert('Isi semua field!');const tot=parse(f.totalAmount),mth=parse(f.monthlyAmount),mos=Math.ceil(tot/Math.max(mth,1));onSave({name:f.name,totalAmount:tot,monthlyAmount:mth,remainingMonths:mos,totalMonths:mos})}
    else if(type==='debt'){if(!f.name||!f.amount)return alert('Isi nama dan jumlah!');onSave({name:f.name,amount:parse(f.amount),type:f.debtType,note:f.note,dueDate:f.dueDate})}
    else if(type==='goal'){if(!f.name||!f.targetAmount)return alert('Isi nama dan target!');onSave({name:f.name,targetAmount:parse(f.targetAmount),currentAmount:parse(f.currentAmount),deadline:f.deadline})}
    else if(type==='account'){if(!f.name||!f.bankId)return alert('Pilih bank dan isi nama!');onSave({name:f.name,bankId:f.bankId,balance:parse(f.balance),accountNumber:f.accountNumber})}
    else if(type==='investment'){if(!f.symbol||!f.quantity||!f.buyPrice)return alert('Isi simbol, qty, dan harga beli!');onSave({type:f.investType,symbol:f.symbol.toUpperCase(),name:f.investName||f.symbol,quantity:parse(f.quantity),buyPriceIDR:parse(f.buyPrice),curPriceIDR:parse(f.curPriceIDR)||parse(f.buyPrice),unit:f.unit})}
  }
  const selBank=BANK_LIST.find(b=>b.id===f.bankId)||BANK_LIST[BANK_LIST.length-1]
  const accent=accents[type]||'#6366F1'

  return(
    <div>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:'20px'}}>
        <h2 style={{fontSize:'17px',fontWeight:'800',margin:0,color:accent}}>{titles[type]}</h2>
        <button onClick={onClose} style={{background:th.divider,border:'none',borderRadius:'50%',width:'34px',height:'34px',fontSize:'16px',cursor:'pointer',fontWeight:'700',color:th.textSub,fontFamily:'inherit'}}>✕</button>
      </div>

      {(type==='income'||type==='expense')&&<>
        <label style={s.label}>Jumlah (Rp)</label>
        <input style={s.input} type="number" placeholder="Contoh: 5000000" value={f.amount} onChange={e=>upd('amount',e.target.value)}/>
        <label style={s.label}>Kategori</label>
        <select style={s.input} value={f.category} onChange={e=>upd('category',e.target.value)}>
          <option value="">Pilih kategori...</option>
          {(type==='income'?['Gaji','Bonus','Freelance','Investasi','Bisnis','Transfer Masuk','Lainnya']:['Makan','Transport','Belanja','Tagihan','Hiburan','Kesehatan','Pendidikan','Transfer Keluar','Lainnya']).map(c=><option key={c}>{c}</option>)}
        </select>
        <label style={s.label}>Tanggal</label>
        <input style={s.input} type="date" value={f.date} onChange={e=>upd('date',e.target.value)}/>
        <label style={s.label}>Catatan (opsional)</label>
        <input style={s.input} placeholder="Deskripsi transaksi..." value={f.note} onChange={e=>upd('note',e.target.value)}/>
      </>}

      {type==='installment'&&<>
        <label style={s.label}>Nama Cicilan</label><input style={s.input} placeholder="cth: Cicilan HP, Motor..." value={f.name} onChange={e=>upd('name',e.target.value)}/>
        <label style={s.label}>Total Hutang (Rp)</label><input style={s.input} type="number" placeholder="0" value={f.totalAmount} onChange={e=>upd('totalAmount',e.target.value)}/>
        <label style={s.label}>Cicilan/Bulan (Rp)</label><input style={s.input} type="number" placeholder="0" value={f.monthlyAmount} onChange={e=>upd('monthlyAmount',e.target.value)}/>
        {f.totalAmount&&f.monthlyAmount&&<div style={{background:'rgba(99,102,241,0.1)',borderRadius:'9px',padding:'9px 12px',marginBottom:'12px',fontSize:'13px',color:'#6366F1',fontWeight:'600'}}>Estimasi {Math.ceil(parse(f.totalAmount)/Math.max(parse(f.monthlyAmount),1))} bulan cicilan</div>}
      </>}

      {type==='debt'&&<>
        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:'10px',marginBottom:'14px'}}>
          {[['hutang','💳 Hutang Saya'],['piutang','💰 Piutang Saya']].map(([v,l])=><button key={v} onClick={()=>upd('debtType',v)} style={{padding:'11px',border:`2px solid ${f.debtType===v?accent:th.cardBorder}`,borderRadius:'9px',background:f.debtType===v?accent+'18':th.card,fontWeight:'700',cursor:'pointer',fontSize:'13px',color:f.debtType===v?accent:th.textSub,fontFamily:'inherit'}}>{l}</button>)}
        </div>
        <label style={s.label}>Nama</label><input style={s.input} placeholder="Nama orang/institusi..." value={f.name} onChange={e=>upd('name',e.target.value)}/>
        <label style={s.label}>Jumlah (Rp)</label><input style={s.input} type="number" placeholder="0" value={f.amount} onChange={e=>upd('amount',e.target.value)}/>
        <label style={s.label}>Jatuh Tempo</label><input style={s.input} type="date" value={f.dueDate} onChange={e=>upd('dueDate',e.target.value)}/>
        <label style={s.label}>Catatan</label><input style={s.input} placeholder="Keterangan..." value={f.note} onChange={e=>upd('note',e.target.value)}/>
      </>}

      {type==='goal'&&<>
        <label style={s.label}>Nama Goal</label><input style={s.input} placeholder="cth: Beli rumah, Liburan Jepang..." value={f.name} onChange={e=>upd('name',e.target.value)}/>
        <label style={s.label}>Target Dana (Rp)</label><input style={s.input} type="number" placeholder="0" value={f.targetAmount} onChange={e=>upd('targetAmount',e.target.value)}/>
        <label style={s.label}>Dana Terkumpul (Rp)</label><input style={s.input} type="number" placeholder="0" value={f.currentAmount} onChange={e=>upd('currentAmount',e.target.value)}/>
        <label style={s.label}>Deadline</label><input style={s.input} type="date" value={f.deadline} onChange={e=>upd('deadline',e.target.value)}/>
        {f.targetAmount&&f.currentAmount&&<div style={{background:'rgba(139,92,246,0.1)',borderRadius:'9px',padding:'9px 12px',marginBottom:'12px',fontSize:'13px',color:'#8B5CF6',fontWeight:'600'}}>Progress: {Math.min(100,Math.round((parse(f.currentAmount)/Math.max(parse(f.targetAmount),1))*100))}% · Kurang: Rp{Math.max(0,parse(f.targetAmount)-parse(f.currentAmount)).toLocaleString('id-ID')}</div>}
      </>}

      {type==='account'&&<>
        <label style={s.label}>Pilih Bank / Dompet</label>
        <div style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:'8px',marginBottom:'14px'}}>
          {BANK_LIST.map(b=><button key={b.id} onClick={()=>upd('bankId',b.id)} style={{padding:'9px 6px',border:`2px solid ${f.bankId===b.id?b.color:th.cardBorder}`,borderRadius:'10px',background:f.bankId===b.id?b.bg:th.card,cursor:'pointer',textAlign:'center',fontFamily:'inherit'}}><div style={{fontSize:'18px',marginBottom:'3px'}}>{b.emoji}</div><div style={{fontSize:'11px',fontWeight:'700',color:f.bankId===b.id?b.color:th.textSub,lineHeight:'1.2'}}>{b.name}</div></button>)}
        </div>
        {f.bankId&&<div style={{background:selBank.bg,border:`1.5px solid ${selBank.color}40`,borderRadius:'10px',padding:'10px 14px',marginBottom:'14px',display:'flex',alignItems:'center',gap:'10px'}}><div style={{width:'34px',height:'34px',borderRadius:'8px',background:selBank.color,display:'flex',alignItems:'center',justifyContent:'center',fontSize:'17px'}}>{selBank.emoji}</div><p style={{fontSize:'14px',fontWeight:'700',color:selBank.color,margin:0}}>{selBank.name}</p></div>}
        <label style={s.label}>Nama Akun / Label</label><input style={s.input} placeholder="cth: BCA Utama, Tabungan Darurat..." value={f.name} onChange={e=>upd('name',e.target.value)}/>
        <label style={s.label}>Nomor Rekening (opsional)</label><input style={s.input} type="tel" placeholder="cth: 1234567890" value={f.accountNumber} onChange={e=>upd('accountNumber',e.target.value)} maxLength={20}/>
        <label style={s.label}>Saldo Saat Ini (Rp)</label><input style={s.input} type="number" placeholder="0" value={f.balance} onChange={e=>upd('balance',e.target.value)}/>
      </>}

      {type==='investment'&&<>
        <label style={s.label}>Jenis Investasi</label>
        <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:'8px',marginBottom:'14px'}}>
          {INVEST_TYPES.map(t=><button key={t.id} onClick={()=>upd('investType',t.id)} style={{padding:'9px 4px',border:`2px solid ${f.investType===t.id?t.color:th.cardBorder}`,borderRadius:'10px',background:f.investType===t.id?`${t.color}18`:th.card,cursor:'pointer',textAlign:'center',fontFamily:'inherit'}}><div style={{fontSize:'18px',marginBottom:'2px'}}>{t.icon}</div><div style={{fontSize:'10px',fontWeight:'700',color:f.investType===t.id?t.color:th.textSub,lineHeight:'1.2'}}>{t.label.split(' ')[0]}</div></button>)}
        </div>
        {f.investType==='crypto'&&<><label style={s.label}>Pilih Crypto</label><div style={{display:'flex',gap:'6px',flexWrap:'wrap',marginBottom:'12px'}}>{CRYPTO_LIST.map(([sym,name])=><button key={sym} onClick={()=>{upd('symbol',sym);upd('investName',name);upd('unit',sym)}} style={{padding:'5px 10px',border:`1.5px solid ${f.symbol===sym?'#F59E0B':th.cardBorder}`,borderRadius:'20px',background:f.symbol===sym?'rgba(245,158,11,0.12)':th.card,cursor:'pointer',fontSize:'12px',fontWeight:'700',color:f.symbol===sym?'#F59E0B':th.textSub,fontFamily:'inherit'}}>{sym}</button>)}</div></>}
        {f.investType==='stock_id'&&<><label style={s.label}>Saham IDX</label><div style={{display:'flex',gap:'6px',flexWrap:'wrap',marginBottom:'12px'}}>{IDX_POP.map(sym=><button key={sym} onClick={()=>{upd('symbol',sym+'.JK');upd('investName',sym);upd('unit','lot')}} style={{padding:'5px 10px',border:`1.5px solid ${f.symbol===sym+'.JK'?'#6366F1':th.cardBorder}`,borderRadius:'20px',background:f.symbol===sym+'.JK'?'rgba(99,102,241,0.12)':th.card,cursor:'pointer',fontSize:'12px',fontWeight:'700',color:f.symbol===sym+'.JK'?'#6366F1':th.textSub,fontFamily:'inherit'}}>{sym}</button>)}</div></>}
        {f.investType==='stock_global'&&<><label style={s.label}>Saham Global</label><div style={{display:'flex',gap:'6px',flexWrap:'wrap',marginBottom:'12px'}}>{GLOBAL_POP.map(([sym,name])=><button key={sym} onClick={()=>{upd('symbol',sym);upd('investName',name);upd('unit','share')}} style={{padding:'5px 10px',border:`1.5px solid ${f.symbol===sym?'#3B82F6':th.cardBorder}`,borderRadius:'20px',background:f.symbol===sym?'rgba(59,130,246,0.12)':th.card,cursor:'pointer',fontSize:'12px',fontWeight:'700',color:f.symbol===sym?'#3B82F6':th.textSub,fontFamily:'inherit'}}>{sym}</button>)}</div></>}
        {f.investType==='gold'&&<><label style={s.label}>Satuan Emas</label><div style={{display:'flex',gap:'8px',marginBottom:'12px'}}>{[['gram','Gram'],['oz','Troy Oz'],['karat','Karat']].map(([v,l])=><button key={v} onClick={()=>{upd('unit',v);upd('symbol','GOLD');upd('investName','Emas')}} style={{flex:1,padding:'9px',border:`1.5px solid ${f.unit===v?'#D97706':th.cardBorder}`,borderRadius:'8px',background:f.unit===v?'rgba(217,119,6,0.12)':th.card,cursor:'pointer',fontSize:'13px',fontWeight:'700',color:f.unit===v?'#D97706':th.textSub,fontFamily:'inherit'}}>{l}</button>)}</div></>}
        <label style={s.label}>Kode / Simbol</label><input style={s.input} placeholder="cth: BTC, BBCA.JK, AAPL, GOLD..." value={f.symbol} onChange={e=>upd('symbol',e.target.value.toUpperCase())}/>
        <label style={s.label}>Nama Lengkap</label><input style={s.input} placeholder="cth: Bitcoin, Bank BCA..." value={f.investName} onChange={e=>upd('investName',e.target.value)}/>
        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:'10px'}}>
          <div><label style={s.label}>Jumlah</label><input style={{...s.input}} type="number" placeholder="0" value={f.quantity} onChange={e=>upd('quantity',e.target.value)}/></div>
          <div><label style={s.label}>Satuan</label><input style={{...s.input}} placeholder="unit/lot/gram" value={f.unit} onChange={e=>upd('unit',e.target.value)}/></div>
        </div>
        <label style={s.label}>Harga Beli per unit (Rp)</label><input style={s.input} type="number" placeholder="0" value={f.buyPrice} onChange={e=>upd('buyPrice',e.target.value)}/>
        <label style={s.label}>Harga Saat Ini (Rp, opsional)</label><input style={s.input} type="number" placeholder="Kosongkan untuk update otomatis" value={f.curPriceIDR} onChange={e=>upd('curPriceIDR',e.target.value)}/>
        {f.quantity&&f.buyPrice&&<div style={{background:'rgba(16,185,129,0.1)',borderRadius:'9px',padding:'9px 12px',marginBottom:'12px',fontSize:'13px',color:'#10B981',fontWeight:'600'}}>Modal: Rp{(parse(f.quantity)*parse(f.buyPrice)).toLocaleString('id-ID')}</div>}
      </>}

      <button onClick={save} style={{background:`linear-gradient(135deg,${accent},${accent}CC)`,color:'#fff',border:'none',borderRadius:'12px',fontSize:'15px',fontWeight:'700',cursor:'pointer',width:'100%',padding:'14px',marginTop:'4px',fontFamily:'inherit'}}>💾 Simpan</button>
    </div>
  )
}

/* ══════════════ SETTINGS PAGE ══════════════ */
function SettingsPage({darkMode,setDarkMode,language,setLanguage,userName,setUserName,userAvatar,setUserAvatar,userEmail,setUserEmail,pin,setPin,notifBudget,setNotifBudget,notifGoal,setNotifGoal,notifDebt,setNotifDebt,autoRefresh,setAutoRefresh,joinDate,data,setData,currency,setCurrency,setShowCurrencyModal,handleLogout,setWsModal,workspaces,th,t,s}){
  const [editName,setEditName]=useState(false)
  const [editEmail,setEditEmail]=useState(false)
  const [tempName,setTempName]=useState(userName)
  const [tempEmail,setTempEmail]=useState(userEmail)
  const [pinModal,setPinModal]=useState(null)
  const [pinStep,setPinStep]=useState(1)
  const [pinInput,setPinInput]=useState('')
  const [pinNew,setPinNew]=useState('')
  const [pinMsg,setPinMsg]=useState('')
  const [showResetConfirm,setShowResetConfirm]=useState(false)
  const [exported,setExported]=useState(false)

  const totTx=(data.transactions||[]).length,totAcc=(data.accounts||[]).length,totInv=(data.investments||[]).length

  const SH=({icon,title})=>(
    <div style={{display:'flex',alignItems:'center',gap:'8px',marginBottom:'12px',marginTop:'4px'}}>
      <span style={{fontSize:'16px'}}>{icon}</span>
      <h3 style={{fontSize:'12px',fontWeight:'800',color:th.textMuted,letterSpacing:'0.8px',margin:0,textTransform:'uppercase'}}>{title}</h3>
    </div>
  )
  const TR=({icon,label,sub,value,onChange})=>(
    <div style={{display:'flex',alignItems:'center',gap:'12px',padding:'13px 0',borderBottom:`1px solid ${th.divider}`}}>
      <span style={{fontSize:'18px',width:'26px',textAlign:'center'}}>{icon}</span>
      <div style={{flex:1}}><p style={{fontSize:'14px',fontWeight:'700',color:th.text,margin:0}}>{label}</p>{sub&&<p style={{fontSize:'12px',color:th.textMuted,margin:'2px 0 0'}}>{sub}</p>}</div>
      <div onClick={onChange} style={{width:'44px',height:'24px',borderRadius:'12px',background:value?'#6366F1':'#334155',cursor:'pointer',position:'relative',transition:'background 0.2s',flexShrink:0}}>
        <div style={{position:'absolute',top:'3px',left:value?'21px':'3px',width:'18px',height:'18px',borderRadius:'50%',background:'#fff',boxShadow:'0 1px 4px rgba(0,0,0,0.3)',transition:'left 0.2s'}}/>
      </div>
    </div>
  )

  const handleExport=()=>{
    const d=JSON.stringify({exportDate:new Date().toISOString(),user:userName,data},null,2)
    const b=new Blob([d],{type:'application/json'});const u=URL.createObjectURL(b)
    const a=document.createElement('a');a.href=u;a.download=`asisten-keuangan-backup-${today()}.json`;a.click();URL.revokeObjectURL(u)
    setExported(true);setTimeout(()=>setExported(false),3000)
  }

  const handlePinAction=()=>{
    if(pinModal==='set'){
      if(pinStep===1){if(pinInput.length<6)return setPinMsg('PIN harus 6 digit');setPinNew(pinInput);setPinInput('');setPinStep(2);setPinMsg('')}
      else{if(pinInput!==pinNew){setPinMsg('PIN tidak cocok');setPinInput('');setPinStep(1);return}setPin(pinInput);setPinModal(null);setPinInput('');setPinNew('');setPinMsg('');setPinStep(1);alert('✅ PIN berhasil dipasang!')}
    }else if(pinModal==='change'){
      if(pinStep===1){if(pinInput!==pin){setPinMsg('PIN lama salah');setPinInput('');return}setPinInput('');setPinStep(2);setPinMsg('')}
      else if(pinStep===2){if(pinInput.length<6)return setPinMsg('PIN baru harus 6 digit');setPinNew(pinInput);setPinInput('');setPinStep(3);setPinMsg('')}
      else{if(pinInput!==pinNew){setPinMsg('PIN tidak cocok');setPinInput('');setPinStep(2);return}setPin(pinInput);setPinModal(null);setPinInput('');setPinNew('');setPinMsg('');setPinStep(1);alert('✅ PIN berhasil diubah!')}
    }else if(pinModal==='reset'){setPin('');setPinModal(null);setPinInput('');setPinMsg('');setPinStep(1);alert('✅ PIN dihapus.')}
  }

  return<>
    {/* Profile Card */}
    <div style={{background:'linear-gradient(135deg,#0D0D1A,#1a1a3e)',borderRadius:'20px',padding:'22px 20px',marginBottom:'18px',position:'relative',overflow:'hidden',border:'1px solid #252540'}}>
      <div style={{position:'absolute',top:'-30px',right:'-30px',width:'120px',height:'120px',background:'rgba(99,102,241,0.1)',borderRadius:'50%'}}/>
      <div style={{display:'flex',alignItems:'center',gap:'14px',marginBottom:'14px'}}>
        <div style={{width:'60px',height:'60px',borderRadius:'50%',background:'rgba(99,102,241,0.2)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:'30px',border:'2px solid rgba(99,102,241,0.4)',cursor:'pointer'}}>
          {userAvatar}
        </div>
        <div style={{flex:1}}>
          {editName?<div style={{display:'flex',gap:'6px',alignItems:'center'}}>
            <input value={tempName} onChange={e=>setTempName(e.target.value)} style={{flex:1,padding:'6px 10px',borderRadius:'8px',border:'1px solid #6366F1',fontSize:'15px',fontWeight:'700',outline:'none',background:'#1E1E35',color:'#fff',fontFamily:'inherit'}} maxLength={30} autoFocus/>
            <button onClick={()=>{setUserName(tempName);setEditName(false)}} style={{background:'#10B981',color:'#fff',border:'none',borderRadius:'6px',padding:'6px 10px',cursor:'pointer',fontFamily:'inherit'}}>✓</button>
            <button onClick={()=>{setTempName(userName);setEditName(false)}} style={{background:'rgba(255,255,255,0.1)',color:'#fff',border:'none',borderRadius:'6px',padding:'6px 10px',cursor:'pointer',fontFamily:'inherit'}}>✕</button>
          </div>:<div style={{display:'flex',alignItems:'center',gap:'8px'}}>
            <p style={{fontSize:'19px',fontWeight:'800',color:'#fff',margin:0}}>{userName}</p>
            <button onClick={()=>{setTempName(userName);setEditName(true)}} style={{background:'rgba(255,255,255,0.1)',border:'none',borderRadius:'6px',padding:'3px 8px',cursor:'pointer',color:'rgba(255,255,255,0.6)',fontSize:'12px',fontFamily:'inherit'}}>✏️</button>
          </div>}
          {editEmail?<div style={{display:'flex',gap:'6px',alignItems:'center',marginTop:'6px'}}>
            <input value={tempEmail} onChange={e=>setTempEmail(e.target.value)} type="email" style={{flex:1,padding:'5px 8px',borderRadius:'7px',border:'1px solid #6366F1',fontSize:'12px',outline:'none',background:'#1E1E35',color:'#fff',fontFamily:'inherit'}} placeholder="email@contoh.com" autoFocus/>
            <button onClick={()=>{setUserEmail(tempEmail);setEditEmail(false)}} style={{background:'#10B981',color:'#fff',border:'none',borderRadius:'6px',padding:'5px 8px',cursor:'pointer',fontFamily:'inherit'}}>✓</button>
            <button onClick={()=>{setTempEmail(userEmail);setEditEmail(false)}} style={{background:'rgba(255,255,255,0.1)',color:'#fff',border:'none',borderRadius:'6px',padding:'5px 8px',cursor:'pointer',fontFamily:'inherit'}}>✕</button>
          </div>:<div style={{display:'flex',alignItems:'center',gap:'6px',marginTop:'4px'}}>
            <p style={{fontSize:'12px',color:'rgba(255,255,255,0.5)',margin:0}}>{userEmail||'Tambah email...'}</p>
            <button onClick={()=>{setTempEmail(userEmail);setEditEmail(true)}} style={{background:'transparent',border:'none',cursor:'pointer',color:'rgba(255,255,255,0.4)',fontSize:'11px',padding:'1px 4px',fontFamily:'inherit'}}>✏️</button>
          </div>}
        </div>
      </div>
      <div style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:'8px'}}>
        {[{n:totTx,l:'Transaksi'},{n:totAcc,l:'Rekening'},{n:totInv,l:'Investasi'}].map(it=>(
          <div key={it.l} style={{background:'rgba(255,255,255,0.07)',borderRadius:'10px',padding:'8px',textAlign:'center'}}>
            <p style={{fontSize:'18px',fontWeight:'800',color:'#fff',margin:0}}>{it.n}</p>
            <p style={{fontSize:'10px',color:'rgba(255,255,255,0.5)',margin:0}}>{it.l}</p>
          </div>
        ))}
      </div>
    </div>

    {/* Avatar picker */}
    <div style={s.card}>
      <p style={{fontSize:'12px',fontWeight:'700',color:th.textMuted,margin:'0 0 10px',textTransform:'uppercase',letterSpacing:'0.5px'}}>Pilih Avatar</p>
      <div style={{display:'flex',gap:'8px',flexWrap:'wrap'}}>
        {AVATAR_EMOJIS.map(em=>(
          <button key={em} onClick={()=>setUserAvatar(em)} style={{width:'40px',height:'40px',fontSize:'22px',border:`2px solid ${userAvatar===em?'#6366F1':th.cardBorder}`,borderRadius:'50%',background:userAvatar===em?'rgba(99,102,241,0.15)':th.card,cursor:'pointer',display:'flex',alignItems:'center',justifyContent:'center',fontFamily:'inherit'}}>{em}</button>
        ))}
      </div>
    </div>

    <SH icon="🎨" title="Tampilan"/>
    <div style={s.card}>
      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:'10px'}}>
        {[{val:false,icon:'☀️',label:'Light'},{val:true,icon:'🌙',label:'Dark'}].map(tm=>(
          <button key={String(tm.val)} onClick={()=>setDarkMode(tm.val)} style={{padding:'14px 12px',border:`2px solid ${darkMode===tm.val?'#6366F1':th.cardBorder}`,borderRadius:'12px',background:darkMode===tm.val?'rgba(99,102,241,0.15)':th.card,cursor:'pointer',textAlign:'center',fontFamily:'inherit'}}>
            <div style={{fontSize:'26px',marginBottom:'6px'}}>{tm.icon}</div>
            <p style={{fontSize:'13px',fontWeight:'800',color:darkMode===tm.val?'#6366F1':th.text,margin:0}}>{tm.label}</p>
            {darkMode===tm.val&&<div style={{marginTop:'7px',background:'#6366F1',borderRadius:'20px',padding:'2px 8px',display:'inline-block'}}><span style={{fontSize:'10px',color:'#fff',fontWeight:'700'}}>Aktif</span></div>}
          </button>
        ))}
      </div>
    </div>

    <SH icon="🌐" title="Bahasa"/>
    <div style={s.card}>
      {LANGUAGES.map(lang=>(
        <button key={lang.code} onClick={()=>setLanguage(lang.code)} style={{display:'flex',alignItems:'center',gap:'12px',padding:'12px',border:`1.5px solid ${language===lang.code?'#6366F1':th.cardBorder}`,borderRadius:'12px',background:language===lang.code?'rgba(99,102,241,0.12)':th.card,cursor:'pointer',marginBottom:'8px',width:'100%',textAlign:'left',fontFamily:'inherit'}}>
          <span style={{fontSize:'26px'}}>{lang.flag}</span>
          <div style={{flex:1}}><p style={{fontSize:'14px',fontWeight:'800',color:language===lang.code?'#6366F1':th.text,margin:0}}>{lang.native}</p><p style={{fontSize:'12px',color:th.textMuted,margin:0}}>{lang.name}</p></div>
          {language===lang.code&&<span style={{fontSize:'18px',color:'#6366F1'}}>✓</span>}
        </button>
      ))}
    </div>

    <SH icon="💱" title="Mata Uang"/>
    <div style={s.card}>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}>
        <div><p style={{fontSize:'14px',fontWeight:'700',color:th.text,margin:'0 0 2px'}}>Mata Uang Aktif</p><p style={{fontSize:'12px',color:th.textMuted,margin:0}}>Semua nominal dikonversi realtime</p></div>
        <button onClick={()=>setShowCurrencyModal(true)} style={{display:'flex',alignItems:'center',gap:'8px',background:th.divider,border:`1px solid ${th.cardBorder}`,borderRadius:'10px',padding:'9px 14px',cursor:'pointer',fontFamily:'inherit'}}>
          <span style={{fontSize:'16px'}}>{CURRENCIES.find(c=>c.code===currency)?.flag}</span>
          <span style={{fontSize:'13px',fontWeight:'800',color:th.text}}>{currency}</span>
          <span style={{fontSize:'11px',color:th.textMuted}}>▾</span>
        </button>
      </div>
    </div>

    <SH icon="🗂️" title="Workspace"/>
    <div style={s.card}>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}>
        <div><p style={{fontSize:'14px',fontWeight:'700',color:th.text,margin:'0 0 2px'}}>{workspaces.length} Workspace Aktif</p><p style={{fontSize:'12px',color:th.textMuted,margin:0}}>Kelola workspace keuangan kamu</p></div>
        <button onClick={()=>setWsModal(true)} style={{background:'rgba(99,102,241,0.12)',color:'#6366F1',border:'1px solid rgba(99,102,241,0.25)',borderRadius:'10px',padding:'8px 14px',fontSize:'13px',cursor:'pointer',fontWeight:'700',fontFamily:'inherit'}}>Kelola →</button>
      </div>
    </div>

    <SH icon="🔐" title="Keamanan"/>
    <div style={s.card}>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',padding:'8px 0',borderBottom:`1px solid ${th.divider}`,marginBottom:'8px'}}>
        <div style={{display:'flex',alignItems:'center',gap:'12px'}}><span style={{fontSize:'20px'}}>🔑</span><div><p style={{fontSize:'14px',fontWeight:'700',color:th.text,margin:0}}>PIN Keamanan</p><p style={{fontSize:'12px',color:th.textMuted,margin:0}}>{pin?'● ● ● ● ● ● (aktif)':'Belum diatur'}</p></div></div>
        <div style={{display:'flex',gap:'6px'}}>
          {!pin?<button onClick={()=>{setPinModal('set');setPinStep(1);setPinInput('');setPinMsg('')}} style={{background:'rgba(99,102,241,0.12)',color:'#6366F1',border:'1px solid rgba(99,102,241,0.25)',borderRadius:'8px',padding:'7px 14px',fontSize:'12px',cursor:'pointer',fontWeight:'700',fontFamily:'inherit'}}>Buat PIN</button>
          :<><button onClick={()=>{setPinModal('change');setPinStep(1);setPinInput('');setPinMsg('')}} style={{background:th.divider,color:th.textSub,border:`1px solid ${th.cardBorder}`,borderRadius:'8px',padding:'7px 12px',fontSize:'12px',cursor:'pointer',fontWeight:'700',fontFamily:'inherit'}}>Ubah</button>
          <button onClick={()=>{setPinModal('reset');setPinInput('');setPinMsg('')}} style={{background:'rgba(239,68,68,0.1)',color:'#EF4444',border:'none',borderRadius:'8px',padding:'7px 12px',fontSize:'12px',cursor:'pointer',fontWeight:'700',fontFamily:'inherit'}}>Reset</button></>}
        </div>
      </div>
      <div style={{display:'flex',alignItems:'center',gap:'10px',padding:'4px 0'}}>
        <span style={{fontSize:'18px'}}>🔒</span>
        <p style={{fontSize:'13px',color:th.textMuted,margin:0}}>Data tersimpan hanya di perangkat ini · Tidak dikirim ke server</p>
        <span style={{color:'#10B981',fontSize:'16px',marginLeft:'auto'}}>✓</span>
      </div>
    </div>

    <SH icon="🔔" title="Notifikasi"/>
    <div style={s.card}>
      <TR icon="📊" label="Peringatan Budget" sub="Notifikasi saat pengeluaran melebihi 80%" value={notifBudget} onChange={()=>setNotifBudget(p=>!p)}/>
      <TR icon="🎯" label="Reminder Goal" sub="Ingatkan saat mendekati deadline" value={notifGoal} onChange={()=>setNotifGoal(p=>!p)}/>
      <TR icon="💳" label="Jatuh Tempo Hutang" sub="Notifikasi 7 hari sebelum jatuh tempo" value={notifDebt} onChange={()=>setNotifDebt(p=>!p)}/>
    </div>

    <SH icon="⚡" title="Harga Realtime"/>
    <div style={s.card}>
      <p style={{fontSize:'14px',fontWeight:'700',color:th.text,margin:'0 0 12px'}}>Auto-Refresh Investasi</p>
      <div style={{display:'flex',gap:'8px',flexWrap:'wrap'}}>
        {[['off','Mati'],['5m','5 Mnt'],['15m','15 Mnt'],['30m','30 Mnt']].map(([v,l])=>(
          <button key={v} onClick={()=>setAutoRefresh(v)} style={{flex:1,padding:'9px',border:`1.5px solid ${autoRefresh===v?'#6366F1':th.cardBorder}`,borderRadius:'8px',background:autoRefresh===v?'rgba(99,102,241,0.12)':th.card,cursor:'pointer',fontSize:'12px',fontWeight:'700',color:autoRefresh===v?'#6366F1':th.textSub,fontFamily:'inherit'}}>{l}</button>
        ))}
      </div>
    </div>

    <SH icon="💾" title="Data & Backup"/>
    <div style={s.card}>
      <div style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:'8px',marginBottom:'14px'}}>
        {[{n:totTx,l:'Transaksi',c:'#6366F1'},{n:totAcc,l:'Rekening',c:'#10B981'},{n:totInv,l:'Investasi',c:'#F59E0B'}].map(st=>(
          <div key={st.l} style={{background:th.divider,borderRadius:'10px',padding:'10px',textAlign:'center'}}><p style={{fontSize:'18px',fontWeight:'800',color:st.c,margin:0}}>{st.n}</p><p style={{fontSize:'11px',color:th.textMuted,margin:0}}>{st.l}</p></div>
        ))}
      </div>
      {exported&&<div style={{background:'rgba(16,185,129,0.12)',border:'1px solid rgba(16,185,129,0.25)',borderRadius:'8px',padding:'8px 12px',marginBottom:'10px',fontSize:'13px',color:'#10B981',fontWeight:'600'}}>✅ Backup berhasil diunduh!</div>}
      <button onClick={handleExport} style={{width:'100%',padding:'12px',background:'rgba(99,102,241,0.12)',color:'#6366F1',border:'1px solid rgba(99,102,241,0.25)',borderRadius:'10px',fontSize:'14px',fontWeight:'700',cursor:'pointer',marginBottom:'8px',fontFamily:'inherit'}}>📤 Export Backup Data (JSON)</button>
      <button onClick={()=>setShowResetConfirm(true)} style={{width:'100%',padding:'12px',background:'transparent',color:'#EF4444',border:'1.5px solid rgba(239,68,68,0.3)',borderRadius:'10px',fontSize:'14px',fontWeight:'700',cursor:'pointer',fontFamily:'inherit'}}>🗑️ Reset Semua Data</button>
    </div>

    <SH icon="ℹ️" title="Tentang Aplikasi"/>
    <div style={{...s.card,textAlign:'center',padding:'20px'}}>
      <div style={{width:'56px',height:'56px',borderRadius:'16px',background:'linear-gradient(135deg,#6366F1,#8B5CF6)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:'26px',margin:'0 auto 12px'}}>✦</div>
      <p style={{fontSize:'18px',fontWeight:'800',color:th.text,margin:'0 0 4px'}}>Assistant Keuangan AI</p>
      <p style={{fontSize:'12px',color:th.textMuted,margin:'0 0 14px'}}>Versi 3.0 · Multi-Workspace · AI-Powered</p>
      <p style={{fontSize:'12px',color:th.textMuted,margin:0}}>Dibuat dengan ❤️ · © 2025</p>
    </div>

    {/* PIN MODAL */}
    {pinModal&&(
      <div style={{position:'fixed',inset:0,background:'rgba(0,0,0,0.7)',zIndex:300,display:'flex',alignItems:'center',justifyContent:'center',padding:'20px'}}>
        <div style={{background:th.sidebar,borderRadius:'20px',padding:'24px 20px',width:'100%',maxWidth:'340px',border:'1px solid #252540'}}>
          <div style={{textAlign:'center',marginBottom:'18px'}}>
            <div style={{fontSize:'36px',marginBottom:'8px'}}>🔐</div>
            <h3 style={{fontSize:'18px',fontWeight:'800',color:'#fff',margin:'0 0 4px'}}>{pinModal==='set'?'Buat PIN':pinModal==='change'?'Ubah PIN':'Reset PIN'}</h3>
            <p style={{fontSize:'13px',color:'#64748B',margin:0}}>{pinModal==='reset'?'PIN kamu akan dihapus':pinStep===1&&pinModal==='change'?'Masukkan PIN lama':pinStep===2||pinModal==='set'&&pinStep===1?'Masukkan PIN 6 digit':'Konfirmasi PIN baru'}</p>
          </div>
          {pinMsg&&<div style={{background:'rgba(239,68,68,0.12)',border:'1px solid rgba(239,68,68,0.25)',borderRadius:'8px',padding:'8px 12px',marginBottom:'12px',textAlign:'center',fontSize:'13px',color:'#EF4444',fontWeight:'600'}}>{pinMsg}</div>}
          {pinModal!=='reset'&&<>
            <input type="password" maxLength={6} placeholder="● ● ● ● ● ●" value={pinInput} onChange={e=>setPinInput(e.target.value.replace(/\D/g,'').slice(0,6))}
              style={{width:'100%',padding:'13px',border:'2px solid #6366F1',borderRadius:'12px',fontSize:'22px',textAlign:'center',letterSpacing:'8px',boxSizing:'border-box',outline:'none',background:'#1E1E35',color:'#fff',marginBottom:'10px',fontFamily:'inherit'}}/>
            <div style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:'8px',marginBottom:'14px'}}>
              {['1','2','3','4','5','6','7','8','9','','0','⌫'].map((d,i)=>(
                <button key={i} onClick={()=>{if(d==='⌫')setPinInput(p=>p.slice(0,-1));else if(d)setPinInput(p=>(p+d).slice(0,6))}}
                  style={{padding:'13px',background:d?'#1E1E35':'transparent',border:`1px solid ${d?'#252540':'transparent'}`,borderRadius:'10px',fontSize:'17px',fontWeight:'700',cursor:d?'pointer':'default',color:'#fff',fontFamily:'inherit'}}>
                  {d}
                </button>
              ))}
            </div>
          </>}
          <div style={{display:'flex',gap:'10px'}}>
            <button onClick={()=>{setPinModal(null);setPinInput('');setPinNew('');setPinMsg('');setPinStep(1)}} style={{flex:1,padding:'12px',background:'#1E1E35',color:'#94A3B8',border:'1px solid #252540',borderRadius:'10px',fontSize:'14px',fontWeight:'700',cursor:'pointer',fontFamily:'inherit'}}>Batal</button>
            <button onClick={handlePinAction} style={{flex:2,padding:'12px',background:'linear-gradient(135deg,#6366F1,#8B5CF6)',color:'#fff',border:'none',borderRadius:'10px',fontSize:'14px',fontWeight:'700',cursor:'pointer',fontFamily:'inherit'}}>
              {pinModal==='reset'?'Ya, Reset':pinStep<3&&pinModal!=='set'?'Lanjut →':'Simpan'}
            </button>
          </div>
        </div>
      </div>
    )}

    {showResetConfirm&&(
      <div style={{position:'fixed',inset:0,background:'rgba(0,0,0,0.7)',zIndex:300,display:'flex',alignItems:'center',justifyContent:'center',padding:'20px'}}>
        <div style={{background:th.sidebar,borderRadius:'20px',padding:'24px 20px',width:'100%',maxWidth:'340px',textAlign:'center',border:'1px solid #252540'}}>
          <div style={{fontSize:'46px',marginBottom:'12px'}}>⚠️</div>
          <h3 style={{fontSize:'18px',fontWeight:'800',color:'#EF4444',margin:'0 0 10px'}}>Reset Semua Data?</h3>
          <p style={{fontSize:'14px',color:'#94A3B8',marginBottom:'18px',lineHeight:'1.6'}}>Semua transaksi, rekening, investasi, cicilan, hutang, dan goal di workspace ini akan <strong style={{color:'#EF4444'}}>dihapus permanen</strong>.</p>
          <div style={{display:'flex',gap:'10px'}}>
            <button onClick={()=>setShowResetConfirm(false)} style={{flex:1,padding:'12px',background:'#1E1E35',color:'#94A3B8',border:'1px solid #252540',borderRadius:'10px',fontSize:'14px',fontWeight:'700',cursor:'pointer',fontFamily:'inherit'}}>Batal</button>
            <button onClick={()=>{setData({transactions:[],installments:[],debts:[],goals:[],accounts:[],investments:[]});setShowResetConfirm(false);alert('✅ Data direset.')}} style={{flex:2,padding:'12px',background:'#EF4444',color:'#fff',border:'none',borderRadius:'10px',fontSize:'14px',fontWeight:'700',cursor:'pointer',fontFamily:'inherit'}}>🗑️ Hapus Semua</button>
          </div>
        </div>
      </div>
    )}
  </>
}

/* ══════════════ LOGIN SCREEN ══════════════ */
function LoginScreen({onLogin}){
  const [tab,setTab]=useState('login')
  const [name,setName]=useState('')
  const [email,setEmail]=useState('')
  const [pass,setPass]=useState('')
  const [pass2,setPass2]=useState('')
  const [err,setErr]=useState('')
  const [loading,setLoading]=useState(false)

  const doRegister=async()=>{
    if(!name.trim() || !email.trim()) return setErr('Masukkan nama dan email')
    if(pass.length < 6) return setErr('Password minimal 6 karakter')
    if(pass !== pass2) return setErr('Password tidak cocok')
    
    setLoading(true)
    try {
      const userCredential = await createUserWithEmailAndPassword(auth, email, pass)
      const user = userCredential.user
      
      // Simpan data profil awal ke Firestore
      await setDoc(doc(db, "users", user.uid), {
        name: name,
        email: email,
        createdAt: new Date().toISOString()
      });
      
      onLogin()
    } catch (e) {
      setErr(e.message)
    } finally {
      setLoading(false)
    }
  }

  const doLogin=async()=>{
    if(!email.trim() || !pass) return setErr('Isi email dan password')
    setLoading(true)
    try {
      await signInWithEmailAndPassword(auth, email, pass)
      onLogin()
    } catch (e) {
      setErr('Email atau password salah')
    } finally {
      setLoading(false)
    }
  }

  return(
    <div style={{minHeight:'100vh',background:'#0D0D1A',display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',padding:'20px',fontFamily:'"Plus Jakarta Sans",system-ui,sans-serif',position:'relative',overflow:'hidden'}}>
      <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600;700;800&display=swap" rel="stylesheet"/>
      <style>{`@keyframes float{0%,100%{transform:translateY(0)}50%{transform:translateY(-12px)}}`}</style>
      
      <div style={{textAlign:'center',marginBottom:'32px',zIndex:1,animation:'float 4s ease-in-out infinite'}}>
        <div style={{width:'72px',height:'72px',borderRadius:'22px',background:'linear-gradient(135deg,#6366F1,#8B5CF6)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:'36px',margin:'0 auto 16px',boxShadow:'0 8px 32px rgba(99,102,241,0.4)'}}>✦</div>
        <h1 style={{fontSize:'26px',fontWeight:'800',color:'#fff',margin:'0 0 6px',letterSpacing:'-0.5px'}}>Assistant Keuangan AI</h1>
        <p style={{fontSize:'14px',color:'rgba(255,255,255,0.5)',margin:'0 0 14px'}}>Kelola keuangan cerdas dengan AI</p>
      </div>

      <div style={{background:'#161625',borderRadius:'24px',padding:'26px 22px',width:'100%',maxWidth:'380px',zIndex:1,boxShadow:'0 20px 60px rgba(0,0,0,0.5)',border:'1px solid #252540'}}>
        <div style={{display:'flex',background:'#0D0D1A',borderRadius:'12px',padding:'4px',marginBottom:'20px',border:'1px solid #252540'}}>
          {[['login','🔑 Masuk'],['register','✨ Daftar']].map(([v,l])=>(
            <button key={v} onClick={()=>{setTab(v);setErr('')}} style={{flex:1,padding:'9px',border:'none',borderRadius:'9px',fontSize:'14px',fontWeight:'700',cursor:'pointer',background:tab===v?'#6366F1':'transparent',color:tab===v?'#fff':'#64748B',transition:'all 0.15s',fontFamily:'inherit'}}>{l}</button>
          ))}
        </div>

        {err&&<div style={{background:'rgba(239,68,68,0.12)',border:'1px solid rgba(239,68,68,0.25)',borderRadius:'9px',padding:'9px 13px',marginBottom:'14px',fontSize:'13px',color:'#F87171',fontWeight:'600'}}>⚠️ {err}</div>}

        {tab==='register'&&<>
          <label style={{fontSize:'12px',fontWeight:'600',color:'#94A3B8',display:'block',marginBottom:'6px',textTransform:'uppercase',letterSpacing:'0.5px'}}>Nama Lengkap</label>
          <input value={name} onChange={e=>setName(e.target.value)} placeholder="Nama Anda" style={{width:'100%',padding:'12px 14px',border:'1.5px solid #252540',borderRadius:'10px',fontSize:'15px',boxSizing:'border-box',marginBottom:'12px',outline:'none',background:'#1E1E35',color:'#fff',fontFamily:'inherit'}}/>
        </>}
        <label style={{fontSize:'12px',fontWeight:'600',color:'#94A3B8',display:'block',marginBottom:'6px',textTransform:'uppercase',letterSpacing:'0.5px'}}>Email</label>
        <input value={email} onChange={e=>setEmail(e.target.value)} type="email" placeholder="email@contoh.com" style={{width:'100%',padding:'12px 14px',border:'1.5px solid #252540',borderRadius:'10px',fontSize:'15px',boxSizing:'border-box',marginBottom:'12px',outline:'none',background:'#1E1E35',color:'#fff',fontFamily:'inherit'}}/>
        <label style={{fontSize:'12px',fontWeight:'600',color:'#94A3B8',display:'block',marginBottom:'6px',textTransform:'uppercase',letterSpacing:'0.5px'}}>Password</label>
        <input value={pass} onChange={e=>setPass(e.target.value)} type="password" placeholder="Minimal 6 karakter" onKeyDown={e=>e.key==='Enter'&&(tab==='login'?doLogin():doRegister())} style={{width:'100%',padding:'12px 14px',border:'1.5px solid #252540',borderRadius:'10px',fontSize:'15px',boxSizing:'border-box',marginBottom:'12px',outline:'none',background:'#1E1E35',color:'#fff',fontFamily:'inherit'}}/>
        {tab==='register'&&<>
          <label style={{fontSize:'12px',fontWeight:'600',color:'#94A3B8',display:'block',marginBottom:'6px',textTransform:'uppercase',letterSpacing:'0.5px'}}>Konfirmasi Password</label>
          <input value={pass2} onChange={e=>setPass2(e.target.value)} type="password" placeholder="Ulangi password" style={{width:'100%',padding:'12px 14px',border:'1.5px solid #252540',borderRadius:'10px',fontSize:'15px',boxSizing:'border-box',marginBottom:'12px',outline:'none',background:'#1E1E35',color:'#fff',fontFamily:'inherit'}}/>
        </>}

        <button onClick={tab==='login'?doLogin:doRegister} disabled={loading} style={{width:'100%',padding:'14px',background:'linear-gradient(135deg,#6366F1,#8B5CF6)',color:'#fff',border:'none',borderRadius:'12px',fontSize:'16px',fontWeight:'800',cursor:'pointer',marginBottom:'12px',boxShadow:'0 4px 16px rgba(99,102,241,0.4)',fontFamily:'inherit'}}>
          {loading?'Memproses...':(tab==='login'?'Masuk →':'Buat Akun ✨')}
        </button>
      </div>
      <p style={{fontSize:'12px',color:'rgba(255,255,255,0.25)',marginTop:'20px',zIndex:1}}>© 2025 Assistant Keuangan AI · v3.0</p>
    </div>
  )
}

/* ══════════════ SHARED TINY COMPONENTS ══════════════ */
function Btn({label,onClick,th}){return <button onClick={onClick} style={{background:'rgba(239,68,68,0.1)',color:'#EF4444',border:'1px solid rgba(239,68,68,0.2)',borderRadius:'6px',padding:'5px 10px',fontSize:'12px',cursor:'pointer',fontWeight:'700',flexShrink:0,fontFamily:'inherit'}}>{label}</button>}
function EmptyState({icon,text,th}){return <div style={{textAlign:'center',padding:'50px 20px',color:th.textMuted}}><div style={{fontSize:'46px',marginBottom:'12px'}}>{icon}</div><p style={{fontSize:'15px',margin:0,fontWeight:'600'}}>{text}</p></div>}
function EditInline({current,onSave,onCancel}){const [v,setV]=useState(String(current||0));return <div style={{display:'flex',gap:'6px',alignItems:'center',marginTop:'4px'}}><input type="number" value={v} onChange={e=>setV(e.target.value)} autoFocus style={{width:'140px',padding:'7px 10px',border:'2px solid #6366F1',borderRadius:'8px',fontSize:'16px',fontWeight:'700',outline:'none',background:'#1E1E35',color:'#fff',fontFamily:'inherit'}}/><button onClick={()=>onSave(v)} style={{padding:'7px 12px',background:'#6366F1',color:'#fff',border:'none',borderRadius:'7px',fontSize:'13px',cursor:'pointer',fontWeight:'700',fontFamily:'inherit'}}>✓</button><button onClick={onCancel} style={{padding:'7px 10px',background:'#334155',color:'#94A3B8',border:'none',borderRadius:'7px',fontSize:'13px',cursor:'pointer',fontWeight:'700',fontFamily:'inherit'}}>✕</button></div>}
function PageHeader({title,action,actionLabel,actionColor,th}){return <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:'14px'}}><h1 style={{fontSize:'20px',fontWeight:'800',margin:0,color:th.text}}>{title}</h1><button onClick={action} style={{padding:'8px 16px',background:actionColor,color:'#fff',border:'none',borderRadius:'9px',fontSize:'14px',fontWeight:'700',cursor:'pointer',fontFamily:'inherit'}}>{actionLabel}</button></div>}
function SummaryBanner({val,label,icon,color,fmtC}){return <div style={{background:color,borderRadius:'14px',padding:'16px',marginBottom:'14px',display:'flex',justifyContent:'space-between',alignItems:'center',boxShadow:`0 4px 16px ${color}40`}}><div><p style={{fontSize:'12px',color:'rgba(255,255,255,0.8)',margin:'0 0 4px',fontWeight:'600'}}>{label}</p><p style={{fontSize:'26px',fontWeight:'800',color:'#fff',margin:0}}>{fmtC(val)}</p></div><span style={{fontSize:'26px'}}>{icon}</span></div>}
function TxCard({t,onDel,fmtC,s,th}){return <div style={{...s.card,display:'flex',justifyContent:'space-between',alignItems:'center'}}><div><p style={{fontSize:'15px',fontWeight:'700',margin:'0 0 3px',color:th.text}}>{t.category}</p>{t.note&&<p style={{fontSize:'13px',color:th.textSub,margin:'0 0 3px'}}>{t.note}</p>}<p style={{fontSize:'12px',color:th.textMuted,margin:0}}>{t.date?new Date(t.date).toLocaleDateString('id-ID',{day:'numeric',month:'short',year:'numeric'}):''}</p></div><div style={{textAlign:'right'}}><p style={{fontSize:'16px',fontWeight:'800',color:t.type==='income'?'#10B981':'#EF4444',margin:'0 0 8px'}}>{t.type==='income'?'+':'-'}{fmtC(t.amount)}</p><Btn label="Hapus" onClick={()=>onDel(t.id)} th={th}/></div></div>}