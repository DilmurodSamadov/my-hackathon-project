import {useEffect,useState,useRef,Fragment} from 'react'
import {Send,Plus,Database} from 'lucide-react'
import {Button} from '@/components/ui/primitives'
import {api} from '@/services/api'

type Turn={role:'user'|'assistant';content:string;error?:boolean}
const prompts=[
 'Jami jihozlar va ularning qiymatini ko‘rsat.',
 'Qaysi jihozlar hali tekshirilmagan?',
 'Qaysi bo‘limda eng ko‘p ta’mirtalab jihoz mavjud?',
 'Inventarizatsiya natijalarini tahlil qilib ber.',
 'Qaysi jihozlarga birinchi navbatda e’tibor berish kerak?',
 'Mas’ul xodimlar bo‘yicha jihozlarni tahlil qil.'
]
function inline(s:string){
 return s.split(/(\*\*.+?\*\*)/g).map((x,i)=>x.startsWith('**')?<strong key={i}>{x.slice(2,-2)}</strong>:<Fragment key={i}>{x}</Fragment>)
}
function Answer({text}:{text:string}){
 const lines=text.split('\n'),out=[]
 for(let i=0;i<lines.length;i++){
   const line=lines[i].trim()
   if(line.includes('|') && /^\s*\|?\s*:?-{3}/.test(lines[i+1]||'')){
     const rows=[line]; i++
     while(lines[i+1]?.includes('|')) rows.push(lines[++i])
     out.push(<div className="overflow-auto my-3" key={i}><table className="text-left text-sm"><tbody>
     {rows.map((row,r)=><tr key={r} className={r===0?'bg-slate-100 font-semibold':''}>{row.trim().replace(/^\||\|$/g,'').split('|').map((c,k)=><td className="border p-2" key={k}>{inline(c.trim())}</td>)}</tr>)}
     </tbody></table></div>)
   }else out.push(<div key={i} className={line?'mb-1':'h-2'}>{inline(line.replace(/^[-*] /,'• ').replace(/^#+ /,''))}</div>)
 }
 return <>{out}</>
}
let session:Turn[]=[]
export function AiChat(){
 const [turns,setTurns]=useState(session),[draft,setDraft]=useState(''),[busy,setBusy]=useState(false)
 const log=useRef<HTMLDivElement>(null)
 useEffect(()=>{if(log.current) log.current.scrollTop=log.current.scrollHeight},[turns,busy])
 async function send(s:string){
   const message=s.trim()
   if(!message||busy)return
   const next:Turn[]=[...turns,{role:'user',content:message}]
   setTurns(next);setDraft('');setBusy(true)
   try{
     const history=turns.filter(t=>!t.error).slice(-10).map(t=>({role:t.role,content:t.content.slice(0,3000)}))
     const res=await api.chat(message,history)
     session=[...next,{role:'assistant',content:res.answer,error:!res.analysis_type.startsWith('get_')&&!res.analysis_type.startsWith('compare_')&&!res.analysis_type.startsWith('analyze_')}]
   }catch{
     session=[...next,{role:'assistant',content:'AI xizmatiga ulanish amalga oshmadi. Qayta urinib ko‘ring.',error:true}]
   }finally{setTurns(session);setBusy(false)}
 }
 return <section className="flex flex-col h-full min-h-[400px] gap-4">
  <div className="flex items-center justify-between">
    <div><h1 className="text-[26px] font-semibold">AI Chat</h1><p className="text-[#475467]">Ma’lumotlar bazasi asosida tahlil va tavsiyalar</p></div>
    <Button disabled={busy} onClick={()=>{session=[];setTurns([]);setDraft('')}}><Plus size={16}/>Yangi suhbat</Button>
  </div>
  <div className="bg-white border rounded-xl flex-1 min-h-0 flex flex-col">
   <div ref={log} role="log" className="flex-1 overflow-y-auto p-5">
    <div className="max-w-[840px] mx-auto space-y-4">
     {!turns.length && <div className="pt-5">
       <h2 className="font-semibold text-lg flex items-center gap-2 mb-4"><Database size={18}/>Bazadan nimani bilmoqchisiz?</h2>
       <div className="grid grid-cols-2 gap-3">{prompts.map(p=><button key={p} className="text-left border rounded-lg p-4 hover:bg-blue-50 hover:border-blue-400" onClick={()=>send(p)}>{p}</button>)}</div>
     </div>}
     {turns.map((t,i)=><div key={i} className={'w-fit max-w-[95%] rounded-lg px-4 py-3 break-words '+(t.role==='user'?'ml-auto bg-[#EFF6FF]':'border')}>
       <div className="font-semibold text-xs text-[#175CD3] mb-1">{t.role==='user'?'Siz':'AssetGuard AI'}</div>
       {t.role==='assistant'?<Answer text={t.content}/>:<div className="whitespace-pre-wrap">{t.content}</div>}
     </div>)}
     {busy&&<p role="status">Bazadagi ma’lumotlar tahlil qilinmoqda…</p>}
    </div>
   </div>
   <div className="border-t p-4"><div className="max-w-[840px] mx-auto flex gap-3 items-center">
    <textarea aria-label="Savol" maxLength={2000} rows={2} value={draft} onChange={e=>setDraft(e.target.value)}
      onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();send(draft)}}}
      placeholder="Jihozlar, inventarizatsiya yoki moliyaviy ko‘rsatkichlar haqida so‘rang..."
      className="resize-none flex-1 min-w-0 border rounded-lg p-3"/>
    <Button disabled={!draft.trim()||busy} onClick={()=>send(draft)}><Send size={16}/>Yuborish</Button>
   </div></div>
  </div>
 </section>
}
