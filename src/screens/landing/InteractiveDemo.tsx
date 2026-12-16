"use client";

import { useState } from "react";

export function InteractiveDemo() {
  const [tab, setTab] = useState('todo');
  return (
    <section className="section" id="demo">
      <div className="section-head center">
        <div className="section-eyebrow">LIVE DEMO</div>
        <h2 className="section-title" style={{margin:'0 auto 14px'}}>직접 한 번 <span className="hand">눌러보세요.</span></h2>
        <p className="section-sub">로그인 없이 여기서 바로 눌러 볼 수 있어요. 맛보기라 여기 적은 내용은 저장되지 않아요.</p>
      </div>
      <div className="demo">
        <div className="demo-side">
          <div>
            <div className="demo-eyebrow">— 한 번 끄적여보세요</div>
            <h3>적는 건<br/>한 줄이면 충분해요.</h3>
            <p>할 일을 적고 체크하거나, 메모를 고치고 지출 예시를 둘러보세요. 앱에서는 일정을 &lsquo;내일 3시 회의&rsquo;처럼 적으면 날짜와 시간이 채워져요.</p>
            <div className="demo-tabs">
              <button type="button" aria-pressed={tab === 'todo'} className={"demo-tab" + (tab==='todo'?' on':'')} onClick={()=>setTab('todo')}>✓ 할 일</button>
              <button type="button" aria-pressed={tab === 'spend'} className={"demo-tab" + (tab==='spend'?' on':'')} onClick={()=>setTab('spend')}>₩ 지출</button>
              <button type="button" aria-pressed={tab === 'memo'} className={"demo-tab" + (tab==='memo'?' on':'')} onClick={()=>setTab('memo')}>✎ 메모</button>
            </div>
          </div>
          <div className="demo-tip">
            <span>💡 Tip —</span>
            할 일을 적고 <kbd>Enter</kbd>로 추가
          </div>
        </div>
        <div className="demo-stage">
          {tab==='todo' && <TodoDemo/>}
          {tab==='spend' && <SpendDemo/>}
          {tab==='memo' && <MemoDemo/>}
        </div>
      </div>
    </section>
  );
}

function TodoDemo() {
  const [items, setItems] = useState([
    { id:1, text:'디자인 시안 발송', tag:'할일', done:false },
    { id:2, text:'아침 운동 30분', tag:'할일', done:true },
    { id:3, text:'엄마한테 전화하기', tag:'할일', done:false },
  ]);
  const [val, setVal] = useState('');
  const add = () => {
    if (!val.trim()) return;
    setItems([{ id: Date.now(), text: val, tag:'할일', done:false }, ...items]);
    setVal('');
  };
  return (
    <>
      <div className="qa-input-row">
        <input className="qa-input" aria-label="할 일" placeholder="떠오른 일을 적어보세요…" value={val} onChange={e=>setVal(e.target.value)} onKeyDown={e=>e.key==='Enter'&&!e.nativeEvent.isComposing&&add()}/>
        <button type="button" className="qa-add" onClick={add}>추가</button>
      </div>
      <ul className="qa-list">
        {items.map(it => (
          <li key={it.id} className={"qa-item" + (it.done?' done':'')}>
            <button type="button" className="qa-check" aria-label={it.text} aria-pressed={it.done} onClick={()=>setItems(items.map(x=>x.id===it.id?{...x,done:!x.done}:x))}>
              {it.done && <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l5 5L20 7"/></svg>}
            </button>
            <span className="qa-text">{it.text}</span>
            <span className="qa-tag">#{it.tag}</span>
            <button type="button" className="qa-del" aria-label={`${it.text} 삭제`} onClick={()=>setItems(items.filter(x=>x.id!==it.id))}>×</button>
          </li>
        ))}
      </ul>
    </>
  );
}

function SpendDemo() {
  const bars = [42, 65, 48, 72, 55, 80, 38];
  const cats = [
    { color:'var(--pink)', name:'식비', amt:'₩ 384,200' },
    { color:'var(--blue)', name:'교통', amt:'₩ 92,400' },
    { color:'var(--yellow)', name:'쇼핑', amt:'₩ 218,000' },
    { color:'var(--green)', name:'기타', amt:'₩ 64,500' },
  ];
  return (
    <>
      <div className="spend-stat">
        <b>₩ 759,100</b>
        <span className="delta">▼ 전월比 32%</span>
      </div>
      <div className="spend-bars">
        {bars.map((h,i) => (
          <div key={i} className={"b" + (i===bars.length-1?' hi':'')} style={{height: h+'%'}}>
            <span className="lbl">{['월','화','수','목','금','토','일'][i]}</span>
          </div>
        ))}
      </div>
      <div className="spend-cats">
        {cats.map((c,i) => (
          <div key={i} className="spend-cat">
            <span className="swatch" style={{background:c.color}}/>
            <span className="name">{c.name}</span>
            <span className="amt">{c.amt}</span>
          </div>
        ))}
      </div>
    </>
  );
}

function MemoDemo() {
  const [text, setText] = useState(`오늘의 메모

— 디자인 시스템 v2 회의록
색상 토큰을 3단으로 정리하기로 함
다크 모드는 oklch 기반으로

저녁엔 가까운 빵집 들르기 🥐`);
  return (
    <>
      <div className="memo-demo-wrap">
        <textarea aria-label="메모" value={text} onChange={e=>setText(e.target.value)} spellCheck={false}/>
      </div>
      <div className="memo-stat">
        <span><b>{text.length}</b>자</span>
        <span>·</span>
        <span><b>{text.split(/\s+/).filter(Boolean).length}</b>단어</span>
        <span>·</span>
        <span style={{marginLeft:'auto', color:'#4a8d5a'}}>● 앱에서는 자동 저장</span>
      </div>
    </>
  );
}
