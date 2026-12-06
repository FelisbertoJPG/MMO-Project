// AS PARTES DO CORPO que a aba Modelo do editor edita (o tamanho, o giro e o andar de cada uma: modelagem.js `aplicarModelagem`, passo 1)
// e a conta delas AO CONTRÁRIO. Sem dependência nenhuma: o jogo (modelagem.js), o editor (pelo alvo) e as ferramentas do Node
// (ferramentas/armadura-de-arquivo/) usam o mesmo arquivo.

/**
 * As partes que se editam: { id, nome, e UMA regra — `tudo`, `ossos` (os nomes, no esqueleto
 * do guerreiro), `origem` ou `lugar` }; `pivo`: a junta (ou [a do lado +x, a do −x]) em
 * volta da qual ela cresce; `lados`: é um par (o x de `mover` é "para fora" nos dois).
 */
export const PARTES = [
  { id: 'corpo', nome: 'Corpo inteiro', tudo: true },
  { id: 'cabeca', nome: 'Cabeça', ossos: /^Head$/, pivo: ['Head'] },
  { id: 'cabelo', nome: 'Cabelo', origem: 'cabelo', pivo: ['Head'] },
  { id: 'barba', nome: 'Barba', origem: 'barba', pivo: ['Head'] },
  { id: 'sobrancelhas', nome: 'Sobrancelhas', origem: 'sobrancelhas', lados: true },
  { id: 'olhos', nome: 'Olhos', origem: 'olhos', lados: true },
  { id: 'orelhas', nome: 'Orelhas', lugar: 'orelha', lados: true },
  { id: 'presas', nome: 'Presas', origem: 'presas', lados: true },
  // (o pescoço divide o peso com a cabeça e o ombro: `regiao` o faz andar inteiro — `pesosDaParte`; sem `pivo`, cresce em volta do meio dele)
  { id: 'pescoco', nome: 'Pescoço', regiao: 'pescoco' },
  { id: 'pescocoCabeca', nome: 'Pescoço e cabeça', regiao: 'pescocoCabeca', pivo: ['Neck'] },
  { id: 'ombros', nome: 'Ombros', ossos: /^Collar[LR]$/, pivo: ['CollarL', 'CollarR'], lados: true },
  { id: 'peito', nome: 'Peito', ossos: /^Spine(001)?$/, pivo: ['Spine001'] },
  { id: 'busto', nome: 'Busto e top', lugar: 'busto', lados: true },
  { id: 'barriga', nome: 'Barriga', ossos: /^Spine00[23]$/, pivo: ['Spine003'] },
  { id: 'quadril', nome: 'Quadril', ossos: /^Hips$/, pivo: ['Hips'] },
  { id: 'bracos', nome: 'Braços', ossos: /^Arm[LR]$/, pivo: ['ArmL', 'ArmR'], lados: true },
  { id: 'antebracos', nome: 'Antebraços', ossos: /^Elbow[LR]$/, pivo: ['ElbowL', 'ElbowR'], lados: true },
  { id: 'maos', nome: 'Mãos', ossos: /^(Hand|Thumb|Index|Middle|Ring|Pinky)/, pivo: ['HandL', 'HandR'], lados: true },
  { id: 'coxas', nome: 'Coxas', ossos: /^Thigh[lr]$/, pivo: ['Thighl', 'Thighr'], lados: true },
  { id: 'canelas', nome: 'Canelas', ossos: /^Shin[lr]$/, pivo: ['Shinl', 'Shinr'], lados: true },
  { id: 'pes', nome: 'Pés', ossos: /^(Foot[lr]|Toe[LR])$/, pivo: ['Footl', 'Footr'], lados: true },
];

/**
 * AS PARTES DESFEITAS NUMA ARMADURA DE ARQUIVO (06/12/2026, T-033; o dono: "depois de salva ficou a armadura na barriga da personagem").
 * A armadura de arquivo é guardada no corpo do ARQUIVO, antes das partes: o jogo põe as partes da aba Modelo por cima de tudo que a malha
 * fundida tem, armadura inclusive (`aplicarModelagem`, passo 1). O editor a monta na malha COM as partes (a Modelo 4: o "Corpo inteiro" a
 * 87%): gravada como a tela a mostra, ela encolhia de novo e descia 12 cm. Aqui cada ponto volta — as partes na ordem inversa, cada uma a
 * conta do passo 1 ao contrário (no ponto ela é afim). Pega na armadura o "Corpo inteiro" (inteiro) e as partes de OSSOS (o tanto que o
 * ponto pesa nesses ossos, `nomes`/`ossoDe`/`peso` 0–255 — os pesos da armadura). As de origem e de lugar não pegam nela; as de REGIÃO
 * (o pescoço) pegam na gola no jogo, pela posição, e aqui não se desfazem.
 * `pos`: [x, y, z, …] cm; `partes`: as do corpo (assets/modelagem.json, na ordem de lá); `juntas`: nome → [x, y, z] ou {x, y, z} — as do
 * ARQUIVO (os pivôs do passo 1). Devolve um Float64Array novo.
 */
export function desfazerPartes(pos, { partes, juntas, nomes, ossoDe, peso }) {
  const out = Float64Array.from(pos), n = out.length / 3;
  const junta = (nome) => { const v = juntas instanceof Map ? juntas.get(nome) : juntas?.[nome]; return !v ? null : Array.isArray(v) ? v : [v.x, v.y, v.z]; };
  for (const [id, t] of Object.entries(partes ?? {}).reverse()) {
    const p = PARTES.find((x) => x.id === id);
    if (!p || !t || !(p.tudo || p.ossos)) continue;
    const k = t.tamanho ?? 1, s = [k * (t.largura ?? 1), k * (t.altura ?? 1), k * (t.fundo ?? 1)], m = t.mover ?? [0, 0, 0], giro = ((t.giro ?? 0) * Math.PI) / 180;
    const piv = p.tudo ? [[0, 0, 0], [0, 0, 0]] : [junta(p.pivo[0]), junta(p.pivo[1] ?? p.pivo[0])];
    if (!piv[0] || !piv[1]) continue;
    const marca = p.ossos ? (nomes ?? []).map((nm) => p.ossos.test(nm)) : null;
    for (let i = 0; i < n; i++) {
      let f = 1;
      if (marca) { f = 0; for (let q = 0; q < 4; q++) if (marca[ossoDe[i * 4 + q]]) f += peso[i * 4 + q] / 255; f = Math.min(1, f); }
      if (!(f > 0)) continue;
      // (a ida: u' = a·u + b·v + f·m₀·sx, v' = c·u + d·v + f·m₁, w' = e·w + f·m₂ — u, v, w em volta do pivô; a volta resolve isso)
      const lado = p.lados && out[i * 3] < 0 ? 1 : 0, o = piv[lado], sx = lado ? -1 : 1, g = giro * sx, cs = Math.cos(g), sn = Math.sin(g);
      const a = 1 - f + f * s[0] * cs, b = -f * s[1] * sn, c = f * s[0] * sn, d = 1 - f + f * s[1] * cs, e = 1 - f + f * s[2], det = a * d - b * c;
      if (Math.abs(det) < 1e-6 || Math.abs(e) < 1e-6) continue;
      const U = out[i * 3] - o[0] - f * m[0] * sx, V = out[i * 3 + 1] - o[1] - f * m[1], W = out[i * 3 + 2] - o[2] - f * m[2];
      out[i * 3] = o[0] + (d * U - b * V) / det;
      out[i * 3 + 1] = o[1] + (-c * U + a * V) / det;
      out[i * 3 + 2] = o[2] + W / e;
    }
  }
  return out;
}
