import "@/styles/landing.css";
import { Fragment } from "react";
import Link from "next/link";
import { IMAGE_TOOLS_PUBLIC } from "@/lib/feature-flags";
import { InteractiveDemo } from "./InteractiveDemo";
import { LandingNav } from "./LandingNav";
import { LOGIN_HREF, SIGNUP_HREF } from "./links";

// 문구 원칙: 앱에 실제로 있는 기능만 적는다. 사용자 수·평점·후기 같은 수치와
// 아직 없는 기능(영수증 자동 인식, 캘린더 연동, 알림 등)은 쓰지 않는다.
// ============================================================

export function LandingPage() {
  return (
    <div className="landing-root">
      <LandingNav />
      <Hero />
      <Features />
      <InteractiveDemo />
      <Gallery />
      <Faq />
      <CtaBand />
      <Footer />
    </div>
  );
}

// ---------- HERO ----------
function Hero() {
  return (
    <Fragment>
      <HeroDesktop />
      <HeroMobile />
    </Fragment>
  );
}

function HeroDesktop() {
  return (
    <section className="hero hero-desktop">
      {/* paper deco */}
      <div className="paper-pin" style={{ top: -8, left: 60 }} />
      <div className="paper-pin yellow" style={{ top: 14, right: 80 }} />

      <div>
        <span className="hero-badge">
          <span className="dot">✦</span>
          <span><b>새 단장</b> · 종이 그대로의 감성으로</span>
        </span>
        <h1>
          하루를, 종이에<br/>적던 그대로.
          <span className="hand">— <span className="underline">디지털로 옮겼어요</span></span>
        </h1>
        <p className="lead">
          가계부 · 일정 · 메모 · 구독 관리까지. 손글씨로 끄적이던 그 자유로움은 그대로 두고, 한눈에 모아 보기와 검색만 살짝 보태드릴게요.
        </p>
        <div className="hero-cta">
          <Link href={SIGNUP_HREF} className="btn btn-primary btn-lg">
            지금 무료로 시작하기
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
          </Link>
          <a href="#demo" className="btn btn-secondary btn-lg">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M6 4l14 8-14 8z"/></svg>
            라이브 데모 보기
          </a>
        </div>
        <div className="hero-meta">
          <span><span className="check">✓</span> 신용카드 등록 불필요</span>
          <span><span className="check">✓</span> PC·휴대폰 어디서나</span>
        </div>
      </div>

      <div className="hero-preview">
        <div className="paper-tape" style={{ top: -10, left: '38%' }} />
        <div className="paper-tape pink" style={{ bottom: -12, right: 50, transform: 'rotate(5deg)' }} />
        <div className="sticker" style={{ top: -22, right: -8, transform: 'rotate(8deg)' }}>오늘 할 일 ✓</div>
        <div className="sticker pink" style={{ bottom: 28, left: -18, transform: 'rotate(-6deg)' }}>이번 달 -32% ↓</div>

        <div className="hero-preview-tilt">
          <div className="browser-frame">
            <div className="browser-bar">
              <div className="tl"><span/><span/><span/></div>
              <div className="url-bar">
                <div className="lock"/>
                dayflow.cloud/dashboard
              </div>
              <div style={{width: 20}}/>
            </div>
            <div className="browser-body">
              <PreviewApp/>
            </div>
          </div>
        </div>

        {/* curvy arrow doodle */}
        <svg className="arrow-curve" style={{ top: -40, left: -30, width: 90, height: 80 }} viewBox="0 0 90 80" fill="none">
          <path d="M10 20 Q 30 5, 60 20 T 80 60" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeDasharray="3 3"/>
          <path d="M76 56 L80 60 L74 64" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
        <span className="handwave" style={{ position: 'absolute', top: -52, left: 40, transform: 'rotate(-4deg)' }}>이게 진짜 책상 같죠?</span>
      </div>
    </section>
  );
}

function HeroMobile() {
  return (
    <section className="hero-mobile">
      {/* layered paper background */}
      <div className="hm-paper-back" />
      <div className="hm-paper-mid" />

      {/* corner deco */}
      <div className="hm-tape-tl" />
      <div className="hm-pin" />

      {/* badge */}
      <span className="hm-badge">
        <span className="hm-badge-dot">✦</span>
        <b>새 단장</b> · 종이 그대로의 감성
      </span>

      {/* big handwritten title */}
      <h1 className="hm-title">
        <span className="hm-line1">하루를,</span>
        <span className="hm-line2"><span className="hm-hl">종이에 적던</span></span>
        <span className="hm-line3">그대로<span className="hm-period">.</span></span>
        <span className="hm-sub-hand">— 디지털로 옮겼어요</span>
      </h1>

      <p className="hm-lead">
        가계부·일정·메모·구독을 한 곳에. 손글씨의 자유로움은 그대로,<br/>
        모아 보기는 한 화면에서.
      </p>

      {/* mini paper collage */}
      <div className="hm-collage">
        {/* receipt */}
        <div className="hm-receipt">
          <div className="hm-receipt-head">
            <span>DAYFLOW</span>
            <span>05.07</span>
          </div>
          <div className="hm-receipt-row"><span>아침 커피</span><span>4,500</span></div>
          <div className="hm-receipt-row"><span>점심</span><span>12,800</span></div>
          <div className="hm-receipt-row strike"><span>택시</span><span>9,200</span></div>
          <div className="hm-receipt-row"><span>책</span><span>18,000</span></div>
          <div className="hm-receipt-divider" />
          <div className="hm-receipt-total">
            <span>합계</span>
            <b>44,500원</b>
          </div>
          <div className="hm-receipt-foot">- 32% ↓ 잘 아꼈어요</div>
        </div>

        {/* postit todo */}
        <div className="hm-postit">
          <div className="hm-postit-tape" />
          <div className="hm-postit-h">오늘 할 일</div>
          <ul>
            <li className="done">아침 운동 30분</li>
            <li className="done">이메일 답장</li>
            <li>디자인 시안 발송</li>
            <li>저녁 7시 약속</li>
          </ul>
        </div>

        {/* sticker note */}
        <div className="hm-sticker">
          빵집<br/>들르기!
        </div>

        {/* mini calendar chip */}
        <div className="hm-cal">
          <div className="hm-cal-h">MAY</div>
          <div className="hm-cal-num">07</div>
          <div className="hm-cal-day">WED</div>
        </div>

        {/* tiny arrow */}
        <svg className="hm-arrow" viewBox="0 0 80 60" fill="none">
          <path d="M8 12 Q 30 4, 55 22 T 72 48" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeDasharray="3 3"/>
          <path d="M68 44 L72 48 L66 52" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
        <span className="hm-handnote">전부 한 곳에 ✨</span>
      </div>

      {/* CTAs */}
      <div className="hm-cta">
        <Link href={SIGNUP_HREF} className="btn btn-primary btn-lg hm-cta-primary">
          지금 무료로 시작하기
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
        </Link>
        <a href="#demo" className="btn btn-secondary btn-lg hm-cta-secondary">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M6 4l14 8-14 8z"/></svg>
          라이브 데모 보기
        </a>
      </div>

      <div className="hm-meta-sub">
        <span className="check">✓</span> 신용카드 등록 불필요 · 무료로 시작
      </div>
    </section>
  );
}

function PreviewApp() {
  return (
    <div className="preview-app">
      <div className="preview-side">
        <div className="pmark">D</div>
        <div className="pico on" title="홈"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/></svg></div>
        <div className="pico" title="가계부"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="6" width="18" height="14" rx="2"/><path d="M3 10h18"/></svg></div>
        <div className="pico" title="일정"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg></div>
        <div className="pico" title="메모"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7"/><path d="M18 2l4 4-9 9H9v-4z"/></svg></div>
        <div className="pico" title="구독"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M17 1l4 4-4 4"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><path d="M7 23l-4-4 4-4"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg></div>
      </div>
      <div className="preview-main">
        <h3>안녕하세요, 민지님 <span className="hand">— 오늘도 화이팅!</span></h3>
        <div className="crumb">2026 · MAY · 07 · WED</div>
        <div className="preview-grid">
          <div className="pcard">
            <h4>이번 달 지출</h4>
            <div className="big">1,284<small>,000원</small></div>
            <div className="delta">▼ 전월比 32% 절약 · 잘하셨어요!</div>
            <div className="bar-mini" style={{marginTop: 12}}>
              <span style={{height:'40%'}}/><span style={{height:'62%'}}/><span style={{height:'48%'}}/>
              <span style={{height:'72%'}}/><span style={{height:'55%'}}/><span style={{height:'80%'}}/>
              <span className="hi" style={{height:'42%'}}/>
            </div>
          </div>
          <div className="pcard">
            <h4>오늘의 할 일</h4>
            <ul>
              <li className="done">아침 운동 30분</li>
              <li className="done">이메일 답장</li>
              <li>디자인 시안 발송</li>
              <li>저녁 약속 — 7시</li>
            </ul>
          </div>
          <div className="pcard" style={{gridColumn: 'span 2', display:'flex', gap:12, alignItems:'center'}}>
            <div style={{flex:1}}>
              <h4 style={{marginBottom:4}}>이번 주 일정</h4>
              <div style={{fontSize:13, color:'var(--ink-soft)', lineHeight:1.5}}>
                회의 <b>3</b> · 약속 <b>2</b> · 마감 <b>1</b>
              </div>
            </div>
            <div style={{display:'flex', gap:3}}>
              {[1,1,0,1,1,0,0].map((v,i)=>(
                <div key={i} style={{width:18, height:32, borderRadius:4, background: v?'var(--ink)':'var(--bg-paper)', border:'1px solid var(--line)'}}/>
              ))}
            </div>
          </div>
        </div>
        <div className="preview-note" style={{ bottom: 14, right: 14 }}>
          저녁엔 빵집 들르기!
        </div>
      </div>
    </div>
  );
}

// ---------- FEATURES ----------
function Features() {
  const feats = [
    {
      ico: 'pink', glyph: 'wallet',
      title: '가계부',
      desc: '카드도, 현금도, 상상의 비상금까지. 적어 두면 분류별로 모아서 보여 줘요.',
      list: ['수입·지출 빠른 기록', '분류별 지출 모아 보기', '최근 12개월 월별 추이'],
    },
    {
      ico: 'blue', glyph: 'cal',
      title: '일정',
      desc: '캘린더는 약속을 위한 게 아니에요. 하루의 리듬을 그리는 거죠.',
      list: ['"내일 3시 회의"처럼 한 줄로 등록', '매일·매주·매월 반복 일정', '다가오는 일정 한눈에 보기'],
    },
    {
      ico: 'green', glyph: 'note',
      title: '메모',
      desc: '머리에 떠오른 그 순간, 그대로. 마크다운도 지원하지만 안 써도 돼요.',
      list: ['폴더·태그로 정리', '쓰는 대로 자동 저장', '즐겨찾기·휴지통'],
    },
    {
      ico: 'yellow', glyph: 'repeat',
      title: '구독 관리',
      desc: '잊고 빠져나가던 그 5,900원. 이제는 미리 보고, 미리 정리하세요.',
      list: ['다가오는 결제일 한눈에', '월·연 환산 합계', '일시정지한 구독 따로 보기'],
    },
  ];
  const glyph = (g: string) => {
    const p = { width:24, height:24, viewBox:"0 0 24 24", fill:"none", stroke:"currentColor", strokeWidth:1.8, strokeLinecap:"round" as const, strokeLinejoin:"round" as const };
    if (g==='wallet') return <svg {...p}><rect x="3" y="6" width="18" height="14" rx="2"/><path d="M3 10h18"/><circle cx="16" cy="15" r="1.2"/></svg>;
    if (g==='cal') return <svg {...p}><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>;
    if (g==='note') return <svg {...p}><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7"/><path d="M18 2l4 4-9 9H9v-4z"/></svg>;
    if (g==='repeat') return <svg {...p}><path d="M17 1l4 4-4 4"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><path d="M7 23l-4-4 4-4"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>;
  };
  return (
    <section className="section" id="features">
      <div className="section-head">
        <div className="section-eyebrow">PRODUCT</div>
        <h2 className="section-title">하루의 모든 조각을 <span className="hand">한 책상 위에.</span></h2>
        <p className="section-sub">
          돈, 시간, 생각. 각각 다른 앱 4개를 오갈 필요가 없어요. Dayflow 한 곳에서 자연스럽게 흐르게 두세요.
        </p>
      </div>
      <div className="features-grid">
        {feats.map((f,i) => (
          <div key={i} className="feat">
            <div className={"feat-ico " + f.ico}>{glyph(f.glyph)}</div>
            <h3>{f.title}</h3>
            <p>{f.desc}</p>
            <ul className="feat-list">
              {f.list.map((l,j) => (
                <li key={j}>
                  <span className="check"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l5 5L20 7"/></svg></span>
                  <span>{l}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

// ---------- GALLERY ----------
function Gallery() {
  return (
    <section className="section" id="gallery">
      <div className="section-head">
        <div className="section-eyebrow">PREVIEW</div>
        <h2 className="section-title">화면이 곧 책상이에요.</h2>
        <p className="section-sub">스티커 메모와 손글씨 — 종이에 쓰던 그 감각을 디지털로 옮겼어요. 아래는 예시 데이터로 그린 화면이에요.</p>
      </div>
      <div className="gallery">
        <div className="gframe">
          <div className="gframe-meta">
            <span className="chip">DESKTOP</span>
            <h4>이번 달 가계부</h4>
          </div>
          <div className="gframe-shot">
            <MiniLedger/>
          </div>
          <p className="gframe-cap"><b>한 줄 입력</b>이면 끝. 분류별 합계와 월별 추이는 따로 정리하지 않아도 바로 볼 수 있어요.</p>
        </div>
        <div className="gframe tall">
          <div className="gframe-meta">
            <span className="chip">MOBILE</span>
            <h4>들고 다니는 책상</h4>
          </div>
          <div className="gframe-shot" style={{padding:24, display:'grid', placeItems:'center'}}>
            <Phone/>
          </div>
        </div>
      </div>
    </section>
  );
}

function MiniLedger() {
  const items = [
    { ico:'☕', name:'어니언 성수', cat:'카페', date:'5/7 14:22', amt:'-7,500' },
    { ico:'🍱', name:'한솥도시락', cat:'식비', date:'5/7 12:08', amt:'-6,800' },
    { ico:'💼', name:'급여 입금', cat:'수입', date:'5/5 09:00', amt:'+3,200,000', plus:true },
    { ico:'🚇', name:'지하철 정기권', cat:'교통', date:'5/4 08:14', amt:'-62,000' },
    { ico:'🛒', name:'쿠팡', cat:'생필품', date:'5/3 21:42', amt:'-34,200' },
  ];
  return (
    <div className="mini-ledger">
      <div className="mlhead">
        <h5>5월 거래내역</h5>
        <span className="bal">잔액 ₩ 4,128,400</span>
      </div>
      {items.map((it,i) => (
        <div key={i} className="mli">
          <div className="ico-mini" style={{fontSize:14}}>{it.ico}</div>
          <div className="info">
            <b>{it.name}</b>
            <span>{it.cat} · {it.date}</span>
          </div>
          <span className={"amt " + (it.plus?'plus':'minus')}>{it.amt}</span>
        </div>
      ))}
    </div>
  );
}

function Phone() {
  return (
    <div className="phone">
      <div className="phone-screen">
        <div className="phone-bar"><span>9:41</span><span>•••</span></div>
        <h6>안녕하세요, 민지님<small>오늘은 좀 가볍네요</small></h6>
        <div className="phone-card" style={{background:'var(--yellow)', borderColor:'var(--yellow-edge)'}}>
          <b style={{display:'block', fontSize:10, color:'var(--ink-mute)', textTransform:'uppercase', letterSpacing:'0.08em'}}>이번 달 지출</b>
          <div style={{fontSize:20, fontWeight:800, marginTop:2}}>₩ 759K</div>
          <div style={{fontFamily:'var(--mono)', fontSize:9, color:'var(--ink-soft)', marginTop:2}}>▼ 32% 절약</div>
        </div>
        <div className="phone-card">
          <b style={{display:'block', fontSize:10, color:'var(--ink-mute)', textTransform:'uppercase', letterSpacing:'0.08em', marginBottom:4}}>오늘 할 일</b>
          <div style={{display:'flex', flexDirection:'column', gap:4}}>
            <div style={{display:'flex', gap:6, alignItems:'center'}}>
              <span style={{width:10, height:10, borderRadius:3, background:'var(--ink)'}}/>
              <span style={{textDecoration:'line-through', color:'var(--ink-mute)'}}>아침 운동</span>
            </div>
            <div style={{display:'flex', gap:6, alignItems:'center'}}>
              <span style={{width:10, height:10, borderRadius:3, border:'1.5px solid var(--line-strong)'}}/>
              <span>디자인 발송</span>
            </div>
            <div style={{display:'flex', gap:6, alignItems:'center'}}>
              <span style={{width:10, height:10, borderRadius:3, border:'1.5px solid var(--line-strong)'}}/>
              <span>저녁 약속</span>
            </div>
          </div>
        </div>
        <div className="phone-card" style={{background:'var(--blue)', borderColor:'var(--blue-edge)'}}>
          <b style={{display:'block', fontSize:10, color:'var(--ink-mute)', textTransform:'uppercase', letterSpacing:'0.08em'}}>다음 일정</b>
          <div style={{fontSize:11, fontWeight:700, marginTop:2}}>저녁 약속 — 7:00 PM</div>
          <div style={{fontFamily:'var(--mono)', fontSize:9, color:'var(--ink-soft)', marginTop:2}}>망원동 · 2시간 후</div>
        </div>
      </div>
    </div>
  );
}

// ---------- FAQ ----------
function Faq() {
  const items = [
    { q: '무료로 시작할 수 있나요?', a: '가계부, 일정, 메모, 구독 관리는 무료로 시작할 수 있어요. 가입할 때 카드 등록은 필요 없어요.' },
    { q: '데이터는 어디에 저장되나요?', a: '클라우드 데이터베이스에 내 계정의 기록으로 저장되고, 다른 사용자는 볼 수 없어요. 설정의 데이터 메뉴에서 거래 내역은 CSV로, 일정과 메모 등 주요 기록은 JSON으로 내려받을 수 있어요.' },
    { q: '다른 앱(노션, 구글 캘린더)과 연동되나요?', a: '아직은 연동 기능이 없어요. 대신 기록은 CSV·JSON 파일로 내보낼 수 있어요.' },
    { q: '휴대폰에서도 쓸 수 있나요?', a: '네. 휴대폰 브라우저로 접속하면 모바일 화면으로 바뀌고, 홈 화면에 추가하면 앱처럼 열 수 있어요.' },
    { q: '탈퇴하면 기록은 어떻게 되나요?', a: '설정에서 회원 탈퇴를 하면 계정과 모든 기록이 바로 삭제되고 되돌릴 수 없어요. 필요한 기록은 탈퇴 전에 내보내기로 받아 두세요.' },
  ];
  return (
    <section className="section" id="faq">
      <div className="section-head center">
        <div className="section-eyebrow">FAQ</div>
        <h2 className="section-title" style={{margin:'0 auto 14px'}}>자주 묻는 질문.</h2>
      </div>
      <div className="faq">
        {items.map((it, i) => (
          <details key={i} className="faq-item" open={i===0}>
            <summary className="faq-q">
              <span>{it.q}</span>
              <span className="plus">+</span>
            </summary>
            <div className="faq-a">{it.a}</div>
          </details>
        ))}
      </div>
    </section>
  );
}

// ---------- CTA BAND ----------
function CtaBand() {
  return (
    <section className="section" id="cta">
      <div className="cta-band">
        <h2>
          오늘부터,<br/>한 곳에서 정리해요.
          <span className="hand">— 5분이면 충분해요</span>
        </h2>
        <p>신용카드도, 약속도 필요 없어요. 그냥 첫 줄을 적어보세요. 나머지는 Dayflow가 함께 정리할게요.</p>
        <div style={{display:'inline-flex', gap:10, flexWrap:'wrap', justifyContent:'center'}}>
          <Link href={SIGNUP_HREF} className="btn btn-primary btn-xl">
            무료로 시작하기
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
          </Link>
          <a href="#demo" className="btn btn-secondary btn-xl">데모 둘러보기</a>
        </div>
        <div className="cta-foot">
          <span>✓ 신용카드 불필요</span>
          <span>✓ 1분 만에 시작</span>
          <span>✓ 언제든 데이터 내보내기</span>
        </div>
      </div>
    </section>
  );
}

// ---------- FOOTER ----------
// 실제로 열리는 곳만 링크한다. 이용약관·개인정보처리방침·고객센터는 문서·창구가 생기면 추가.
function Footer() {
  return (
    <footer className="footer">
      <div className="footer-inner">
        <div className="foot-brand">
          <div style={{display:'flex', alignItems:'center', gap:10}}>
            <span className="brand-mark">D</span>
            <span className="brand-name">Dayflow</span>
          </div>
          <p>종이 위의 자유로움을, 디지털의 가벼움으로. 매일 쓰는 도구일수록 더 다정해야 한다고 믿어요.</p>
        </div>
        <div className="foot-col">
          <h5>제품</h5>
          <ul>
            <li><a href="#features">기능</a></li>
            <li><a href="#demo">데모</a></li>
            <li><a href="#gallery">미리보기</a></li>
            {IMAGE_TOOLS_PUBLIC && <li><Link href="/tools/crop">무료 도구</Link></li>}
          </ul>
        </div>
        <div className="foot-col">
          <h5>시작하기</h5>
          <ul>
            <li><Link href={SIGNUP_HREF}>회원가입</Link></li>
            <li><Link href={LOGIN_HREF}>로그인</Link></li>
            <li><Link href="/forgot">비밀번호 찾기</Link></li>
          </ul>
        </div>
        <div className="foot-col">
          <h5>도움말</h5>
          <ul>
            <li><a href="#faq">자주 묻는 질문</a></li>
          </ul>
        </div>
      </div>
      <div className="footer-bot">
        <span>© 2026 Dayflow</span>
      </div>
    </footer>
  );
}
