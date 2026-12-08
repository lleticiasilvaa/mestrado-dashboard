'use strict';
const $ = id => document.getElementById(id);
const number = new Intl.NumberFormat('pt-BR');
const decimal = (x,d=4) => Number.isFinite(x) ? x.toLocaleString('pt-BR',{minimumFractionDigits:d,maximumFractionDigits:d}) : '—';
const percent = x => Number.isFinite(x) ? `${decimal(x*100,2)}%` : '—';
const esc = text => String(text ?? '—').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const api = dashboardAPI;
let overview = null;
const protocolName = id => ({temporal:'Temporal',por_cartao:'Por cartão',por_usuario:'Por usuário',por_remetente:'Por remetente',official:'Oficial',coles:'CoLES',nppr:'NPPR'}[id]||id);
const splitName = id => ({train:'Treino',val:'Validação',test:'Teste',unlabelled:'Sem rótulo'}[id]||id);
const count = x => Number.isFinite(x) ? number.format(x) : '—';
async function refreshOverview(){
  try {
    overview=await api('/api/datasets');
    const select=$('overviewDataset'), previous=select.value||new URLSearchParams(location.search).get('dataset')||'sparkov';
    select.replaceChildren(...overview.datasets.map(d=>new Option(d.name,d.dataset_id)));
    select.value=overview.datasets.some(d=>d.dataset_id===previous)?previous:(overview.datasets[0]?.dataset_id||'');
    select.disabled=!overview.datasets.length;
    $('overviewStatus').textContent=overview.notices.map(n=>`${n.dataset_id}: ${n.message}`).join(' · ')||'Nenhum relatório de análise disponível.';
    $('overviewStatus').hidden=!!overview.datasets.length&&!overview.notices.length;
    renderDatasetComparison();
    renderOverview();
  }catch(error){$('overviewStatus').textContent=`Não foi possível ler as análises: ${error.message}`;$('overviewStatus').hidden=false;$('overviewContent').hidden=true;$('datasetComparison').textContent=`Comparação indisponível: ${error.message}`;}
}
function renderDatasetComparison(){
  const datasets=overview.datasets;
  $('datasetComparisonCount').textContent=`${datasets.length} datasets`;
  const content=$('datasetComparison');
  content.removeAttribute('role');
  if(!datasets.length){content.textContent='Nenhum relatório disponível para comparação.';return;}
  content.innerHTML=`<div class="table-scroll"><table class="dataset-comparison-table"><thead><tr><th scope="col">Dataset / descrição</th><th scope="col">Volume total</th><th scope="col">Entidades</th><th scope="col">Tarefa alvo</th><th scope="col"><span class="sr-only">Análises</span></th></tr></thead><tbody>${datasets.map(d=>`<tr><td><h3>${esc(d.name)}</h3><p>${esc(d.description.split('. ')[0].replace(/\.$/,'')+'.')}</p></td><td><strong>${count(d.events)}</strong><span>${esc(d.event_unit)}</span></td><td><strong>${count(d.entities)}</strong><span>${esc(d.entity_label)}</span></td><td><h3>${esc(d.task)}</h3><span>${esc(d.task_type)}</span></td><td><button class="detail-button" data-dataset="${esc(d.dataset_id)}" aria-label="Explorar análises de ${esc(d.name)}">Explorar →</button></td></tr>`).join('')}</tbody></table></div>`;
  content.querySelectorAll('[data-dataset]').forEach(button=>button.onclick=()=>{
    $('datasetDetails').open=true;
    $('overviewDataset').value=button.dataset.dataset;
    $('overviewDataset').onchange();
    $('datasets').scrollIntoView({behavior:'smooth',block:'start'});
  });
}
function renderOverview(){
  const d=overview?.datasets.find(d=>d.dataset_id===$('overviewDataset').value), content=$('overviewContent');
  content.hidden=!d;if(!d)return;
  const protocols=[...new Set(d.protocols.map(r=>r.protocol))];
  content.innerHTML=`<div class="dataset-intro"><h2>${esc(d.name)}</h2><p>${esc(d.description)}</p></div><div class="overview-kpis"><div><span>Total de ${esc(d.event_unit.toLocaleLowerCase('pt-BR'))}</span><strong>${count(d.events)}</strong><small>Fonte completa analisada</small></div><div><span>Total de ${esc(d.entity_label.toLocaleLowerCase('pt-BR'))}</span><strong>${count(d.entities)}</strong><small>${esc(d.entity)}</small></div></div><div class="dataset-target"><span class="eyebrow">TAREFA ALVO</span><h3>${esc(d.task_type)}</h3><p>${esc(d.target)}</p></div><div class="overview-note">${esc(d.note)}</div><div class="overview-controls"><label for="overviewProtocol">Protocolo da análise</label><select id="overviewProtocol">${protocols.map(p=>`<option value="${esc(p)}">${esc(protocolName(p))}</option>`).join('')}</select></div><div id="overviewProtocolContent"></div><details class="overview-sources"><summary>Fontes e auditorias</summary><p>Relatórios em reports/datasets/ · contagens lidas a cada atualização.</p><ul>${d.sources.map(s=>`<li>${esc(s)}</li>`).join('')}</ul><p>${Object.entries(d.quality).filter(([k,v])=>typeof v==='number'&&!['rows','events','item_events','clients'].includes(k)).map(([k,v])=>`${esc(k)}: ${count(v)}`).join(' · ')}</p></details>`;
  $('overviewProtocol').value=protocols.includes('temporal')?'temporal':protocols.includes('official')?'official':protocols[0];
  $('overviewProtocol').onchange=()=>renderOverviewProtocol(d);renderOverviewProtocol(d);
}
function renderOverviewProtocol(d){
  const protocol=$('overviewProtocol').value, rows=d.protocols.filter(r=>r.protocol===protocol);
  const history=d.history.filter(r=>r.protocol===protocol), classes=d.classes.filter(r=>r.protocol===protocol);
  const events=r=>r.events??r.item_events, total=rows.reduce((n,r)=>n+(events(r)||0),0);
  const med=r=>r.median_events??Object.entries(r).find(([k])=>k.endsWith('_median'))?.[1];
  const period=r=>r.start?`${r.start.slice(0,10)} → ${r.end.slice(0,10)}`:r.first_time?`${r.first_time.slice(0,10)} → ${r.last_time.slice(0,10)}`:r.first_day!==undefined?`Dias relativos ${r.first_day} → ${r.last_day}`:'—';
  $('overviewProtocolContent').innerHTML=`<div class="overview-bars" aria-label="Distribuição de eventos nas partições">${rows.map(r=>`<div><span>${esc(splitName(r.split))}</span><div class="overview-track"><div style="width:${total?100*events(r)/total:0}%"></div></div><strong>${count(events(r))}</strong></div>`).join('')}</div><div class="table-scroll"><table class="overview-table"><caption>Partições · ${esc(protocolName(protocol))}. Entidades podem reaparecer no temporal; as contagens por partição não devem ser somadas.</caption><thead><tr><th>Parte</th><th>${esc(d.event_unit)}</th><th>Entidades</th><th>${rows.some(r=>r.positives!==undefined)?'Positivos / prevalência':'Clientes rotulados'}</th><th>Mediana de eventos / entidade</th><th>Período</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${esc(splitName(r.split))}</td><td>${count(events(r))}</td><td>${count(r.entities??r.clients)}</td><td>${r.positives!==undefined?`${count(r.positives)} · ${percent(r.prevalence)}`:count(r.labelled_clients)}</td><td>${count(med(r))}</td><td>${esc(period(r))}</td></tr>`).join('')}</tbody></table></div>${history.length?`<div class="overview-history"><h3>Cobertura do histórico causal</h3><p>Fração de eventos com pelo menos 16 / 64 eventos estritamente anteriores disponíveis.</p>${history.map(r=>`<p><strong>${esc(splitName(r.split))}</strong> · ${percent(r.fraction_with_16_past_events)} / ${percent(r.fraction_with_64_past_events)}</p>`).join('')}</div>`:''}${classes.length?`<div class="overview-history"><h3>Distribuição das classes por cliente rotulado</h3><p>${esc(d.dataset_id==='x5_retailhero'?(protocol==='coles'?'Faixas etárias':'Resposta da tarefa de uplift'):d.task)}</p>${[...new Set(classes.map(r=>r.split))].map(split=>`<p><strong>${esc(splitName(split))}</strong> · ${classes.filter(r=>r.split===split).map(r=>`Classe ${esc(r.target)}: ${count(r.len)} (${percent(r.share)})`).join(' · ')}</p>`).join('')}</div>`:''}<p class="overview-footnote">Estatísticas da preparação do dataset. A população avaliada pelos modelos depende da coorte selecionada na página de resultados. Resultados publicados nos artigos não são métricas locais.</p>`;
}
$('overviewDataset').onchange=()=>{const url=new URL(location.href);url.searchParams.set('dataset',$('overviewDataset').value);history.replaceState(null,'',url);renderOverview();};
$('refreshOverview').onclick=refreshOverview;
refreshOverview();
