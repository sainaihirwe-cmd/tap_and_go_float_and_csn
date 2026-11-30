import { Activity, ArrowUpRight, CircleCheck, Clock3, MapPin, TriangleAlert, Truck, Users, Wallet } from 'lucide-react';

const numberFormat=new Intl.NumberFormat('en-GB');
const moneyFormat=new Intl.NumberFormat('en-RW',{style:'currency',currency:'RWF',currencyDisplay:'code',maximumFractionDigits:0});
const formatNumber=value=>numberFormat.format(Number(value)||0);
const formatMoney=value=>moneyFormat.format(Number(value)||0);
const formatTime=value=>value?new Date(value).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'}):'';

function getZoneRows(agents,analytics){
  if(analytics?.zoneRisks?.length)return analytics.zoneRisks;
  const zones=new Map();
  agents.forEach(agent=>{
    const zone=agent.zone||'Unassigned';
    const row=zones.get(zone)||{_id:zone,agents:0,atRisk:0,float:0};
    row.agents+=1;
    row.float+=Number(agent.floatBalance)||0;
    if(agent.status==='at_risk')row.atRisk+=1;
    zones.set(zone,row);
  });
  return [...zones.values()].sort((a,b)=>b.float-a.float);
}

function getActivityDays(timeline){
  const eventCounts=new Map();
  timeline.forEach(event=>{
    const date=event?._id?.day;
    if(date)eventCounts.set(date,(eventCounts.get(date)||0)+(Number(event.count)||0));
  });
  return Array.from({length:7},(_,index)=>{
    const date=new Date();
    date.setUTCDate(date.getUTCDate()-(6-index));
    const key=date.toISOString().slice(0,10);
    return {key,label:date.toLocaleDateString('en-GB',{weekday:'short',timeZone:'UTC'}),count:eventCounts.get(key)||0};
  });
}

export function OverviewPage({
  summary,
  connected,
  agents=[],
  alerts=[],
  dispatches=[],
  analytics,
  onNavigate=()=>{},
  onNewDispatch=()=>{}
}){
  const agentSummary=summary?.agents||{};
  const activeAgents=agentSummary.active??agents.filter(agent=>agent.status==='active').length;
  const totalAgents=agentSummary.total??agents.length;
  const liquidity=agentSummary.liquidity??agents.reduce((total,agent)=>total+(Number(agent.floatBalance)||0),0);
  const atRisk=agentSummary.atRisk??agents.filter(agent=>agent.status==='at_risk').length;
  const transactionCount=summary?.transactions24h??0;
  const zoneRows=getZoneRows(agents,analytics).slice(0,5);
  const highestZoneLiquidity=Math.max(1,...zoneRows.map(zone=>Number(zone.float)||0));
  const activeAlerts=alerts.slice(0,4);
  const recentDispatches=dispatches.filter(dispatch=>['assigned','en_route'].includes(dispatch.status)).slice(0,4);
  const activityDays=getActivityDays(analytics?.timeline||[]);
  const highestActivity=Math.max(1,...activityDays.map(day=>day.count));

  return <section className="page-content overview-page">
    <div className="page-heading overview-heading">
      <div>
        <div className="eyebrow"><span className="pulse"/> LIVE NETWORK</div>
        <h1>Operations overview</h1>
        <p>Keep an eye on agent coverage, float levels, and field operations.</p>
      </div>
      <div className="overview-heading-actions">
        <span className={`overview-connection ${connected?'is-connected':''}`}><i/>{connected?'Live updates':'Reconnecting'}</span>
        <button className="primary-button overview-dispatch-button" type="button" onClick={onNewDispatch}>New dispatch <ArrowUpRight size={14}/></button>
      </div>
    </div>

    <div className="overview-metrics-grid">
      <article className="overview-metric-card">
        <div className="overview-metric-top"><span>Active agents</span><span className="overview-metric-icon green"><Users size={17}/></span></div>
        <strong>{formatNumber(activeAgents)}</strong>
        <small>{formatNumber(totalAgents)} registered in the network</small>
      </article>
      <article className="overview-metric-card">
        <div className="overview-metric-top"><span>Network liquidity</span><span className="overview-metric-icon blue"><Wallet size={17}/></span></div>
        <strong>{formatMoney(liquidity)}</strong>
        <small>Available float across agent balances</small>
      </article>
      <article className="overview-metric-card">
        <div className="overview-metric-top"><span>Agents at risk</span><span className="overview-metric-icon orange"><TriangleAlert size={17}/></span></div>
        <strong>{formatNumber(atRisk)}</strong>
        <small>{formatNumber(summary?.openAlerts??alerts.length)} open support alerts</small>
      </article>
      <article className="overview-metric-card">
        <div className="overview-metric-top"><span>Transactions</span><span className="overview-metric-icon purple"><Activity size={17}/></span></div>
        <strong>{formatNumber(transactionCount)}</strong>
        <small>Recorded in the last 24 hours</small>
      </article>
    </div>

    <div className="overview-panels-grid">
      <section className="panel overview-panel zone-overview-panel">
        <div className="overview-panel-heading">
          <div><h2>Liquidity by zone</h2><p>Float distribution and agents needing support</p></div>
          <button className="overview-link-button" type="button" onClick={()=>onNavigate('liquidity')}>View insights <ArrowUpRight size={13}/></button>
        </div>
        {zoneRows.length?<div className="overview-zone-list">{zoneRows.map(zone=><div className="overview-zone-row" key={zone._id||'unassigned'}>
          <div className="overview-zone-copy"><b>{zone._id||'Unassigned'}</b><span>{formatNumber(zone.agents)} agents · {formatNumber(zone.atRisk)} at risk</span></div>
          <div className="overview-zone-total">{formatMoney(zone.float)}</div>
          <div className="overview-zone-track" aria-label={`${zone._id||'Unassigned'} liquidity ${Math.round((Number(zone.float)||0)/highestZoneLiquidity*100)}% of highest zone`}><i style={{width:`${Math.max(3,(Number(zone.float)||0)/highestZoneLiquidity*100)}%`}}/></div>
        </div>)}</div>:<div className="overview-empty-state"><MapPin size={19}/><span>Zone data will appear when network records are available.</span></div>}
      </section>

      <section className="panel overview-panel attention-overview-panel">
        <div className="overview-panel-heading">
          <div><h2>Priority attention</h2><p>Open alerts that may need a response</p></div>
          <button className="overview-count-pill" type="button" onClick={()=>onNavigate('dispatch')}>{formatNumber(summary?.openAlerts??alerts.length)} open</button>
        </div>
        {activeAlerts.length?<div className="overview-alert-list">{activeAlerts.map(alert=><button className="overview-alert-row" type="button" key={alert._id} onClick={()=>onNavigate('dispatch')}>
          <span className={`overview-alert-icon ${alert.severity==='critical'?'critical':'warning'}`}><TriangleAlert size={15}/></span>
          <span className="overview-alert-copy"><b>{alert.agent?.name||'Agent needs support'}</b><small>{alert.message||`${alert.agent?.place||alert.agent?.zone||'Network location'} · ${alert.state||'open'}`}</small></span>
          <ArrowUpRight className="overview-row-arrow" size={15}/>
        </button>)}</div>:<div className="overview-empty-state clear-state"><CircleCheck size={19}/><span>No open alerts. The network is clear.</span></div>}
        <button className="overview-panel-footer" type="button" onClick={()=>onNavigate('dispatch')}>Open dispatch center <ArrowUpRight size={13}/></button>
      </section>
    </div>

    <div className="overview-panels-grid overview-lower-grid">
      <section className="panel overview-panel activity-overview-panel">
        <div className="overview-panel-heading">
          <div><h2>Network activity</h2><p>Operational events over the last 7 days</p></div>
          <span className="overview-panel-meta"><Clock3 size={13}/>{formatNumber(analytics?.eventCount)} events</span>
        </div>
        <div className="overview-activity-chart" role="img" aria-label="Network events over the last seven days">
          {activityDays.map(day=><div className="overview-activity-day" key={day.key} aria-label={`${day.label}: ${formatNumber(day.count)} events`}>
            <span className="overview-activity-value">{day.count?formatNumber(day.count):''}</span>
            <div className="overview-activity-track"><i style={{height:day.count?`${Math.max(10,day.count/highestActivity*100)}%`:'4px'}}/></div>
            <small>{day.label}</small>
          </div>)}
        </div>
        <div className="overview-chart-legend"><i/> Operational events <span>Last 7 days</span></div>
      </section>

      <section className="panel overview-panel dispatch-overview-panel">
        <div className="overview-panel-heading">
          <div><h2>Active dispatches</h2><p>Assignments currently in the field</p></div>
          <button className="overview-link-button" type="button" onClick={()=>onNavigate('dispatch')}>See all <ArrowUpRight size={13}/></button>
        </div>
        {recentDispatches.length?<div className="overview-dispatch-list">{recentDispatches.map(dispatch=><div className="overview-dispatch-row" key={dispatch._id}>
          <span className="overview-dispatch-icon"><Truck size={16}/></span>
          <span className="overview-dispatch-copy"><b>{dispatch.agent?.name||'Agent'} <span>to</span> {dispatch.distributor?.name||'Distributor'}</b><small>{dispatch.agent?.place||dispatch.agent?.zone||'Network transfer'}</small></span>
          <span className={`overview-dispatch-status ${dispatch.status==='en_route'?'en-route':''}`}>{dispatch.status==='en_route'?'En route':'Assigned'}</span>
        </div>)}</div>:<div className="overview-empty-state"><Truck size={19}/><span>No active dispatches right now.</span></div>}
      </section>
    </div>
  </section>;
}
