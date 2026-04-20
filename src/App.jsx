import { useState, useEffect, useCallback, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  RadarChart, Radar, PolarGrid, PolarAngleAxis,
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Treemap
} from 'recharts'

const API = 'http://localhost:8000'

// ─── Design Tokens ────────────────────────────────────────────────────────────
const FAKE_COLOR = '#ef4444'
const REAL_COLOR = '#22c55e'
const ACCENT = '#f97316'
const MUTED = '#6b7280'

// ─── Micro Components ─────────────────────────────────────────────────────────
const Pill = ({ label, color = 'slate' }) => {
  const map = {
    FAKE: 'bg-red-500/10 text-red-400 border border-red-500/20',
    REAL: 'bg-green-500/10 text-green-400 border border-green-500/20',
    slate: 'bg-slate-700 text-slate-300',
  }
  return (
    <span className={`text-[10px] font-bold tracking-widest uppercase px-2 py-0.5 rounded ${map[label] || map.slate}`}>
      {label}
    </span>
  )
}

const Skeleton = ({ className }) => (
  <div className={`animate-pulse bg-slate-700/50 rounded-lg ${className}`} />
)

const GlowCard = ({ children, className = '', glow = false }) => (
  <div className={`relative rounded-2xl bg-slate-800/60 border border-slate-700/50 backdrop-blur-sm ${glow ? 'shadow-lg shadow-orange-500/5' : ''} ${className}`}>
    {children}
  </div>
)

const StatBox = ({ value, label, sub, color = 'text-white' }) => (
  <div className="flex flex-col gap-1">
    <span className={`text-3xl font-black tabular-nums ${color}`}>{value}</span>
    <span className="text-xs font-semibold text-slate-400 uppercase tracking-widest">{label}</span>
    {sub && <span className="text-[10px] text-slate-500">{sub}</span>}
  </div>
)

const NavBtn = ({ id, label, icon, active, onClick }) => (
  <button
    onClick={() => onClick(id)}
    className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all duration-200
      ${active ? 'bg-orange-500 text-white shadow-lg shadow-orange-500/30' : 'text-slate-400 hover:text-white hover:bg-slate-700/50'}`}
  >
    <span className="text-base">{icon}</span>
    {label}
  </button>
)

// ─── Confusion Matrix ──────────────────────────────────────────────────────────
const ConfusionMatrix = ({ matrix }) => {
  if (!matrix?.length) return null
  const labels = ['REAL', 'FAKE']
  const flat = matrix.flat()
  const maxVal = Math.max(...flat)

  return (
    <div>
      <div className="text-[10px] text-slate-500 uppercase tracking-widest mb-3 text-center">Predicted →</div>
      <div className="grid grid-cols-3 gap-1 text-xs">
        <div />
        {labels.map(l => <div key={l} className="text-center text-slate-400 font-bold text-[10px] uppercase tracking-wider">{l}</div>)}
        {matrix.map((row, ri) => [
          <div key={`label-${ri}`} className="flex items-center justify-end pr-2 text-slate-400 font-bold text-[10px] uppercase tracking-wider">{labels[ri]}</div>,
          ...row.map((val, ci) => {
            const intensity = maxVal ? val / maxVal : 0
            const isDiag = ri === ci
            return (
              <div key={`${ri}-${ci}`}
                className={`rounded-lg p-3 text-center font-black text-sm tabular-nums flex flex-col items-center justify-center gap-0.5
                  ${isDiag ? 'ring-1 ring-orange-500/30' : ''}`}
                style={{
                  background: isDiag
                    ? `rgba(249,115,22,${0.1 + intensity * 0.5})`
                    : `rgba(239,68,68,${0.05 + intensity * 0.3})`,
                }}
              >
                <span className="text-white">{val.toLocaleString()}</span>
                <span className="text-[9px] text-slate-400">{isDiag ? '✓' : '✗'}</span>
              </div>
            )
          })
        ])}
      </div>
      <div className="text-[10px] text-slate-500 mt-2 text-center">← Actual</div>
    </div>
  )
}

// ─── Word Cloud (CSS-based) ────────────────────────────────────────────────────
const WordCloud = ({ words, color }) => {
  if (!words?.length) return null
  const max = words[0]?.count || 1
  return (
    <div className="flex flex-wrap gap-2 items-center">
      {words.map((w, i) => {
        const scale = 0.6 + (w.count / max) * 1.0
        const opacity = 0.4 + (w.count / max) * 0.6
        return (
          <motion.span
            key={w.word}
            initial={{ opacity: 0, scale: 0.5 }}
            animate={{ opacity, scale: 1 }}
            transition={{ delay: i * 0.03 }}
            className="font-bold cursor-default select-none transition-all hover:opacity-100"
            style={{ fontSize: `${Math.max(10, scale * 14)}px`, color, opacity }}
            title={`${w.word}: ${w.count}`}
          >
            {w.word}
          </motion.span>
        )
      })}
    </div>
  )
}

// ─── PREDICT VIEW ─────────────────────────────────────────────────────────────
function PredictView() {
  const [title, setTitle] = useState('')
  const [text, setText] = useState('')
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const examples = [
    {
      label: 'Try a suspicious headline',
      title: 'BREAKING: Government HIDING Secret Plan to Control Population — Whistleblower EXPOSES Everything!',
      text: 'Deep state insiders have leaked explosive documents proving that the mainstream media refuses to cover the truth. Share before they delete this! Anonymous sources confirm what we all suspected.'
    },
    {
      label: 'Try a credible headline',
      title: 'Senate Committee Approves Infrastructure Bill After Bipartisan Negotiations',
      text: 'The Senate infrastructure bill passed with 69 votes on Tuesday, clearing a major hurdle for the $1 trillion package. Senators from both parties praised the compromise, though some fiscal conservatives expressed concerns about the spending levels.'
    },
  ]

  const predict = useCallback(async () => {
    if (!title.trim() && !text.trim()) return
    setLoading(true); setError(''); setResult(null)
    try {
      const res = await fetch(`${API}/predict`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, text }),
      })
      if (!res.ok) throw new Error(await res.text())
      setResult(await res.json())
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }, [title, text])

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-5">
      <div>
        <h2 className="text-2xl font-black text-white mb-1">Article Analyzer</h2>
        <p className="text-slate-400 text-sm">Paste a news headline and article text — 3 classifiers vote on authenticity</p>
      </div>

      {/* Example buttons */}
      <div className="flex gap-2 flex-wrap">
        {examples.map(ex => (
          <button key={ex.label} onClick={() => { setTitle(ex.title); setText(ex.text); setResult(null) }}
            className="text-xs px-3 py-1.5 rounded-lg border border-slate-600 text-slate-400 hover:border-orange-500 hover:text-orange-400 transition-all">
            {ex.label}
          </button>
        ))}
        <button onClick={() => { setTitle(''); setText(''); setResult(null) }}
          className="text-xs px-3 py-1.5 rounded-lg border border-slate-700 text-slate-600 hover:text-slate-400 transition-all">
          Clear
        </button>
      </div>

      <GlowCard className="p-5 space-y-4">
        <div>
          <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block mb-2">Headline / Title</label>
          <input
            value={title}
            onChange={e => setTitle(e.target.value)}
            placeholder="Enter article headline…"
            className="w-full bg-slate-900/50 border border-slate-700 rounded-xl px-4 py-3 text-white text-sm placeholder-slate-600 focus:outline-none focus:border-orange-500/50 transition-colors"
          />
        </div>
        <div>
          <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block mb-2">Article Text</label>
          <textarea
            value={text}
            onChange={e => setText(e.target.value)}
            placeholder="Paste article body here…"
            rows={6}
            className="w-full bg-slate-900/50 border border-slate-700 rounded-xl px-4 py-3 text-white text-sm placeholder-slate-600 focus:outline-none focus:border-orange-500/50 transition-colors resize-none"
          />
        </div>
        <button
          onClick={predict}
          disabled={loading || (!title.trim() && !text.trim())}
          className="w-full py-3 bg-orange-500 hover:bg-orange-400 text-white font-bold rounded-xl transition-all disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2"
        >
          {loading ? (
            <>
              <motion.span animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1, ease: 'linear' }}
                className="inline-block">⟳</motion.span>
              Analyzing…
            </>
          ) : '🔍 Analyze Article'}
        </button>
        {error && <p className="text-red-400 text-xs text-center">{error}</p>}
      </GlowCard>

      <AnimatePresence>
        {result && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            {/* Verdict Banner */}
            <div className={`rounded-2xl p-6 mb-4 border ${result.verdict === 'FAKE'
              ? 'bg-red-500/10 border-red-500/30'
              : 'bg-green-500/10 border-green-500/30'}`}>
              <div className="flex items-center justify-between mb-4">
                <div>
                  <div className="text-4xl font-black tracking-tight" style={{ color: result.verdict === 'FAKE' ? FAKE_COLOR : REAL_COLOR }}>
                    {result.verdict === 'FAKE' ? '⚠ LIKELY FAKE' : '✓ LIKELY REAL'}
                  </div>
                  <div className="text-slate-400 text-sm mt-1">
                    Ensemble of 3 classifiers · {result.confidence}% confidence
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-5xl font-black tabular-nums" style={{ color: result.verdict === 'FAKE' ? FAKE_COLOR : REAL_COLOR }}>
                    {result.confidence}%
                  </div>
                  <div className="text-[10px] text-slate-500 uppercase tracking-widest">Confidence</div>
                </div>
              </div>

              {/* Probability bar */}
              <div className="space-y-2">
                <div className="flex justify-between text-xs text-slate-400">
                  <span>Real probability: {result.real_prob}%</span>
                  <span>Fake probability: {result.fake_prob}%</span>
                </div>
                <div className="h-3 rounded-full bg-slate-800 overflow-hidden flex">
                  <motion.div className="h-full rounded-l-full" style={{ background: REAL_COLOR }}
                    initial={{ width: 0 }} animate={{ width: `${result.real_prob}%` }} transition={{ duration: 0.8 }} />
                  <motion.div className="h-full rounded-r-full" style={{ background: FAKE_COLOR }}
                    initial={{ width: 0 }} animate={{ width: `${result.fake_prob}%` }} transition={{ duration: 0.8 }} />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              {/* Model Votes */}
              <GlowCard className="p-5">
                <div className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-4">Model Votes</div>
                <div className="space-y-3">
                  {Object.entries(result.model_votes).map(([model, vote]) => (
                    <div key={model} className="flex items-center justify-between">
                      <span className="text-xs text-slate-300 capitalize">{model.replace(/_/g, ' ')}</span>
                      <Pill label={vote} color={vote} />
                    </div>
                  ))}
                </div>
                <div className="mt-4 pt-4 border-t border-slate-700">
                  <div className="text-[10px] text-slate-500 mb-1">Closest News Topic Cluster</div>
                  <div className="text-xs text-orange-400 font-semibold">{result.cluster}</div>
                </div>
              </GlowCard>

              {/* Suspicious Phrases */}
              <GlowCard className="p-5">
                <div className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-4">
                  Linguistic Red Flags {result.suspicious_phrases?.length > 0 && (
                    <span className="ml-2 text-red-400">({result.suspicious_phrases.length} found)</span>
                  )}
                </div>
                {result.suspicious_phrases?.length > 0 ? (
                  <div className="space-y-2 max-h-40 overflow-y-auto">
                    {result.suspicious_phrases.map((s, i) => (
                      <div key={i} className="bg-red-500/10 border border-red-500/20 rounded-lg p-2">
                        <div className="text-xs font-bold text-red-400">"{s.phrase}"</div>
                        <div className="text-[10px] text-slate-400 mt-0.5">{s.reason}</div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-xs text-slate-500 flex items-center gap-2">
                    <span className="text-green-400">✓</span> No obvious manipulative phrases detected
                  </div>
                )}
                <div className="mt-4 pt-4 border-t border-slate-700 grid grid-cols-2 gap-3 text-xs text-slate-400">
                  <div>Word count: <span className="text-white font-semibold">{result.word_count}</span></div>
                  <div>Tokens: <span className="text-white font-semibold">{result.processed_tokens}</span></div>
                </div>
              </GlowCard>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── DASHBOARD VIEW ──────────────────────────────────────────────────────────
function DashboardView() {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch(`${API}/overview`).then(r => r.json()).then(d => { setData(d); setLoading(false) }).catch(() => setLoading(false))
  }, [])

  const CustomTooltip = ({ active, payload, label }) => {
    if (!active || !payload?.length) return null
    return (
      <div className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs shadow-xl">
        <p className="text-slate-400 mb-1">{label}</p>
        {payload.map(p => (
          <div key={p.name} className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full" style={{ background: p.color }} />
            <span className="text-white">{p.name}: <strong>{p.value}</strong></span>
          </div>
        ))}
      </div>
    )
  }

  return (
    <div className="max-w-6xl mx-auto p-6 space-y-5">
      <div>
        <h2 className="text-2xl font-black text-white mb-1">Dataset Overview</h2>
        <p className="text-slate-400 text-sm">ISOT Fake News Dataset · Text Classification + K-Means Clustering</p>
      </div>

      {/* Top Stats */}
      <div className="grid grid-cols-4 gap-4">
        {loading ? [0,1,2,3].map(i => <Skeleton key={i} className="h-28" />) : data ? [
          { value: data.total?.toLocaleString(), label: 'Articles', sub: 'ISOT dataset', color: 'text-white' },
          { value: `${data.fake_count?.toLocaleString()}`, label: 'Fake Articles', sub: `${Math.round(data.fake_count / data.total * 100)}% of corpus`, color: 'text-red-400' },
          { value: `${data.real_count?.toLocaleString()}`, label: 'Real Articles', sub: `${Math.round(data.real_count / data.total * 100)}% of corpus`, color: 'text-green-400' },
          { value: `${data.lr_accuracy}%`, label: 'LR Accuracy', sub: `F1: ${data.f1}%`, color: 'text-orange-400' },
        ].map((s, i) => (
          <GlowCard key={i} className="p-5">
            <StatBox {...s} />
          </GlowCard>
        )) : null}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-5 gap-4">
        {/* Confusion Matrix */}
        <GlowCard className="col-span-2 p-5">
          <div className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-4">Confusion Matrix (LR)</div>
          {loading ? <Skeleton className="h-48" /> : <ConfusionMatrix matrix={data?.confusion} />}
        </GlowCard>

        {/* Model Comparison */}
        <GlowCard className="col-span-3 p-5">
          <div className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-4">Model Accuracy Comparison</div>
          {loading ? <Skeleton className="h-48" /> : data ? (
            <ResponsiveContainer width="100%" height={180}>
              <BarChart data={[
                { name: 'Logistic Regression', accuracy: data.lr_accuracy, fill: '#f97316' },
                { name: 'Passive Aggressive', accuracy: data.pa_accuracy, fill: '#8b5cf6' },
                { name: 'Naïve Bayes', accuracy: data.nb_accuracy, fill: '#06b6d4' },
              ]} margin={{ top: 5, right: 10, bottom: 5, left: -10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="name" tick={{ fontSize: 9, fill: '#64748b' }} />
                <YAxis domain={[85, 100]} tick={{ fontSize: 9, fill: '#64748b' }} unit="%" />
                <Tooltip content={<CustomTooltip />} />
                <Bar dataKey="accuracy" radius={[6,6,0,0]}>
                  {[
                    { fill: '#f97316' },
                    { fill: '#8b5cf6' },
                    { fill: '#06b6d4' },
                  ].map((entry, index) => (
                    <Cell key={index} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : null}
          {!loading && data && (
            <div className="grid grid-cols-3 gap-3 mt-3 pt-3 border-t border-slate-700">
              {[
                { label: 'Precision', val: data.f1 },
                { label: 'Recall', val: data.f1 },
                { label: 'AUC-ROC', val: data.auc_roc },
              ].map(m => (
                <div key={m.label} className="text-center">
                  <div className="text-lg font-black text-orange-400">{m.val}%</div>
                  <div className="text-[9px] text-slate-500 uppercase tracking-widest">{m.label}</div>
                </div>
              ))}
            </div>
          )}
        </GlowCard>
      </div>

      {/* Word Clouds */}
      <div className="grid grid-cols-2 gap-4">
        <GlowCard className="p-5">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-2 h-2 rounded-full bg-red-400" />
            <div className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Fake News — Top Words</div>
          </div>
          {loading ? <Skeleton className="h-24" /> : <WordCloud words={data?.fake_words} color={FAKE_COLOR} />}
        </GlowCard>
        <GlowCard className="p-5">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-2 h-2 rounded-full bg-green-400" />
            <div className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Real News — Top Words</div>
          </div>
          {loading ? <Skeleton className="h-24" /> : <WordCloud words={data?.real_words} color={REAL_COLOR} />}
        </GlowCard>
      </div>

      {/* Topic Clusters */}
      <GlowCard className="p-5">
        <div className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-4">
          K-Means Topic Clusters (k=8) — Fake % per Topic
        </div>
        {loading ? <Skeleton className="h-40" /> : data?.clusters ? (
          <ResponsiveContainer width="100%" height={160}>
            <BarChart data={data.clusters.map(c => ({ name: c.label, fake: c.fake_pct, real: 100 - c.fake_pct, count: c.count }))}
              margin={{ top: 5, right: 10, bottom: 30, left: -10 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="name" tick={{ fontSize: 8, fill: '#64748b' }} angle={-25} textAnchor="end" />
              <YAxis tick={{ fontSize: 9, fill: '#64748b' }} unit="%" />
              <Tooltip content={<CustomTooltip />} />
              <Bar dataKey="fake" stackId="a" fill={FAKE_COLOR} name="Fake %" radius={[0,0,0,0]} />
              <Bar dataKey="real" stackId="a" fill={REAL_COLOR} name="Real %" radius={[4,4,0,0]} />
            </BarChart>
          </ResponsiveContainer>
        ) : null}
      </GlowCard>
    </div>
  )
}

// ─── SEARCH VIEW ──────────────────────────────────────────────────────────────
function SearchView() {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('')
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(false)
  const [searched, setSearched] = useState(false)

  const suggestions = ['election fraud claims', 'covid vaccine safety', 'climate change policy', 'immigration border', 'stock market crash']

  const doSearch = useCallback(async (q = query) => {
    if (!q.trim()) return
    setLoading(true); setSearched(true)
    try {
      const res = await fetch(`${API}/search`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: q, top_k: 10, filter_label: filter || null }),
      })
      const d = await res.json()
      setResults(d.results || [])
    } catch { setResults([]) }
    finally { setLoading(false) }
  }, [query, filter])

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-5">
      <div>
        <h2 className="text-2xl font-black text-white mb-1">Corpus Search</h2>
        <p className="text-slate-400 text-sm">TF-IDF cosine similarity search across {searched ? `${results.length} results` : 'all articles'}</p>
      </div>

      <GlowCard className="p-5">
        <div className="flex gap-3 mb-4">
          <div className="relative flex-1">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 text-sm">🔍</span>
            <input
              value={query}
              onChange={e => setQuery(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && doSearch()}
              placeholder="Search news topics, events, keywords…"
              className="w-full bg-slate-900/60 border border-slate-700 rounded-xl pl-10 pr-4 py-3 text-white text-sm placeholder-slate-600 focus:outline-none focus:border-orange-500/50 transition-colors"
            />
          </div>
          <select
            value={filter}
            onChange={e => setFilter(e.target.value)}
            className="bg-slate-900/60 border border-slate-700 rounded-xl px-4 py-3 text-sm text-slate-300 focus:outline-none focus:border-orange-500/50"
          >
            <option value="">All</option>
            <option value="FAKE">Fake Only</option>
            <option value="REAL">Real Only</option>
          </select>
          <button
            onClick={() => doSearch()}
            disabled={loading}
            className="px-6 py-3 bg-orange-500 hover:bg-orange-400 text-white font-bold rounded-xl transition-all disabled:opacity-50"
          >
            Search
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {suggestions.map(s => (
            <button key={s} onClick={() => { setQuery(s); doSearch(s) }}
              className="text-[11px] px-3 py-1 rounded-lg bg-slate-700/50 text-slate-400 hover:text-orange-400 hover:bg-slate-700 transition-all">
              {s}
            </button>
          ))}
        </div>
      </GlowCard>

      {loading && <div className="space-y-3">{[0,1,2].map(i => <Skeleton key={i} className="h-24" />)}</div>}

      {!loading && results.length > 0 && (
        <motion.div className="space-y-3" initial="hidden" animate="visible"
          variants={{ visible: { transition: { staggerChildren: 0.05 } } }}>
          {results.map((r, i) => (
            <motion.div key={i} variants={{ hidden: { opacity: 0, y: 10 }, visible: { opacity: 1, y: 0 } }}>
              <GlowCard className={`p-4 border ${r.label === 'FAKE' ? 'border-red-500/20 hover:border-red-500/40' : 'border-green-500/20 hover:border-green-500/40'} transition-all`}>
                <div className="flex items-start justify-between gap-3 mb-2">
                  <div className="font-semibold text-white text-sm leading-snug flex-1">{r.title}</div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <Pill label={r.label} color={r.label} />
                    <div className="text-right">
                      <div className="text-lg font-black tabular-nums" style={{ color: r.label === 'FAKE' ? FAKE_COLOR : REAL_COLOR }}>{r.score}%</div>
                      <div className="text-[9px] text-slate-500">match</div>
                    </div>
                  </div>
                </div>
                <div className="h-1 rounded-full bg-slate-700 mb-2 overflow-hidden">
                  <motion.div className="h-full rounded-full"
                    style={{ background: r.label === 'FAKE' ? FAKE_COLOR : REAL_COLOR }}
                    initial={{ width: 0 }} animate={{ width: `${r.score}%` }} transition={{ delay: i * 0.05 + 0.2 }} />
                </div>
                <p className="text-xs text-slate-400 leading-relaxed line-clamp-2">{r.text_snippet}…</p>
                <div className="flex gap-4 mt-2 text-[10px] text-slate-600">
                  {r.subject && <span>📂 {r.subject}</span>}
                  {r.date && <span>📅 {r.date}</span>}
                </div>
              </GlowCard>
            </motion.div>
          ))}
        </motion.div>
      )}

      {!loading && searched && results.length === 0 && (
        <div className="text-center py-16 text-slate-500">
          <div className="text-4xl mb-3">🔍</div>
          No results found. Try different keywords.
        </div>
      )}
    </div>
  )
}

// ─── EXPLAINER VIEW ───────────────────────────────────────────────────────────
function ExplainerView() {
  const [metrics, setMetrics] = useState(null)
  const [clusters, setClusters] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([
      fetch(`${API}/metrics`).then(r => r.json()),
      fetch(`${API}/clusters`).then(r => r.json()),
    ]).then(([m, c]) => {
      setMetrics(m)
      setClusters(c.clusters || [])
      setLoading(false)
    }).catch(() => setLoading(false))
  }, [])

  const pipeline = [
    { step: '01', title: 'Raw Dataset', desc: 'ISOT Fake News: Fake.csv (23K) + True.csv (21K)', color: '#f97316', icon: '📄' },
    { step: '02', title: 'Preprocessing', desc: 'Lowercase → strip URLs → remove punctuation → tokenize → stop-word removal → Porter Stemming', color: '#8b5cf6', icon: '✂️' },
    { step: '03', title: 'TF-IDF Vectorizer', desc: '10,000 features · bigrams (1,2) · min_df=2 · sublinear TF scaling', color: '#06b6d4', icon: '📊' },
    { step: '04', title: 'Text Classification', desc: 'Logistic Regression + Passive Aggressive + Naïve Bayes · Ensemble majority vote', color: '#10b981', icon: '🧠' },
    { step: '05', title: 'K-Means Clustering', desc: 'k=8 topic clusters · MiniBatchKMeans · L2 normalized TF-IDF input · centroid-based labels', color: '#f59e0b', icon: '🔵' },
    { step: '06', title: 'Inference', desc: 'Verdict + confidence + model votes + linguistic red flags + cluster assignment', color: '#ec4899', icon: '💡' },
  ]

  return (
    <div className="max-w-5xl mx-auto p-6 space-y-6">
      <div>
        <h2 className="text-2xl font-black text-white mb-1">ML Pipeline Explainer</h2>
        <p className="text-slate-400 text-sm">ADM algorithms: Text Classification (Module 6) + Text Clustering (Module 2)</p>
      </div>

      {/* Pipeline */}
      <GlowCard className="p-6">
        <div className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-5">End-to-End Pipeline</div>
        <div className="grid grid-cols-3 gap-3">
          {pipeline.map((p, i) => (
            <motion.div key={p.step} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.08 }}
              className="rounded-xl p-4 border border-slate-700/50" style={{ background: `${p.color}08` }}>
              <div className="flex items-center gap-2 mb-2">
                <span className="text-xl">{p.icon}</span>
                <span className="text-[9px] font-black uppercase tracking-widest" style={{ color: p.color }}>Step {p.step}</span>
              </div>
              <div className="font-bold text-white text-sm mb-1">{p.title}</div>
              <div className="text-xs text-slate-400 leading-relaxed">{p.desc}</div>
            </motion.div>
          ))}
        </div>
      </GlowCard>

      {/* Metrics */}
      <GlowCard className="p-6">
        <div className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-5">
          Evaluation Metrics — 20% Held-Out Test Set
        </div>
        {loading ? (
          <div className="grid grid-cols-4 gap-3">{[0,1,2,3].map(i => <Skeleton key={i} className="h-24" />)}</div>
        ) : metrics ? (
          <>
            <div className="grid grid-cols-4 gap-3 mb-5">
              {[
                { label: 'LR Accuracy', val: metrics.lr_accuracy, color: '#f97316', desc: 'Logistic Regression' },
                { label: 'PA Accuracy', val: metrics.pa_accuracy, color: '#8b5cf6', desc: 'Passive Aggressive' },
                { label: 'NB Accuracy', val: metrics.nb_accuracy, color: '#06b6d4', desc: 'Naïve Bayes' },
                { label: 'AUC-ROC', val: metrics.auc_roc, color: '#10b981', desc: 'LR (binary)' },
              ].map((m, i) => (
                <motion.div key={m.label} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: i * 0.07 }}
                  className="rounded-xl p-4 bg-slate-900/40 border border-slate-700/50">
                  <div className="text-3xl font-black tabular-nums mb-1" style={{ color: m.color }}>{m.val}%</div>
                  <div className="text-xs font-bold text-slate-300">{m.label}</div>
                  <div className="text-[10px] text-slate-600 mt-0.5">{m.desc}</div>
                  <div className="mt-2 h-1.5 rounded-full bg-slate-700 overflow-hidden">
                    <motion.div className="h-full rounded-full" style={{ background: m.color }}
                      initial={{ width: 0 }} animate={{ width: `${m.val}%` }} transition={{ delay: i * 0.07 + 0.3 }} />
                  </div>
                </motion.div>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-3 text-xs text-slate-400 border-t border-slate-700 pt-4">
              <div>Train: <span className="text-white font-bold">{metrics.train_size?.toLocaleString()} samples</span></div>
              <div>Test: <span className="text-white font-bold">{metrics.test_size?.toLocaleString()} samples</span></div>
              <div>Weighted F1: <span className="text-white font-bold">{metrics.f1}%</span></div>
            </div>
          </>
        ) : <div className="text-slate-500 text-sm text-center py-8">Backend offline — run uvicorn first</div>}
      </GlowCard>

      {/* Algorithm Cards */}
      <div className="grid grid-cols-2 gap-4">
        <GlowCard className="p-5">
          <div className="flex items-center gap-2 mb-4">
            <span className="text-lg">🧠</span>
            <div>
              <div className="font-bold text-white text-sm">Text Classification</div>
              <div className="text-[10px] text-orange-400 uppercase tracking-widest font-bold">ADM Module 6</div>
            </div>
          </div>
          <div className="space-y-2 text-xs text-slate-400">
            {[
              'Logistic Regression: L2-regularized, max_iter=1000, C=1.0',
              'Passive Aggressive: online learning, handles concept drift',
              'Multinomial Naïve Bayes: Bayesian probabilistic baseline',
              'Ensemble: majority vote (2/3) for final verdict',
              '80/20 stratified train-test split, seed=42',
              'TF-IDF features: 10K unigrams + bigrams, sublinear TF',
            ].map((d, i) => (
              <div key={i} className="flex items-start gap-2">
                <div className="w-1 h-1 rounded-full bg-orange-500 mt-1.5 flex-shrink-0" />
                {d}
              </div>
            ))}
          </div>
        </GlowCard>

        <GlowCard className="p-5">
          <div className="flex items-center gap-2 mb-4">
            <span className="text-lg">🔵</span>
            <div>
              <div className="font-bold text-white text-sm">Text Clustering</div>
              <div className="text-[10px] text-purple-400 uppercase tracking-widest font-bold">ADM Module 2</div>
            </div>
          </div>
          <div className="space-y-2 text-xs text-slate-400">
            {[
              'MiniBatchKMeans: k=8, n_init=10, batch_size=1024',
              'Input: L2-normalized TF-IDF matrix (cosine-friendly)',
              'Cluster labels: top centroid terms (junk-word filtered)',
              'Use: topic segmentation of the corpus',
              'Analysis: fake % per cluster reveals topical bias',
              'Random seed=42 for reproducible cluster assignments',
            ].map((d, i) => (
              <div key={i} className="flex items-start gap-2">
                <div className="w-1 h-1 rounded-full bg-purple-500 mt-1.5 flex-shrink-0" />
                {d}
              </div>
            ))}
          </div>
        </GlowCard>
      </div>

      {/* Cluster table */}
      {clusters.length > 0 && (
        <GlowCard className="p-5">
          <div className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-4">Cluster Summary Table</div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-700">
                  {['#', 'Topic Label', 'Articles', 'Fake %', 'Real %', 'Composition'].map(h => (
                    <th key={h} className="text-left text-slate-500 font-bold uppercase tracking-wider pb-2 pr-4">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {clusters.map(c => (
                  <tr key={c.id} className="hover:bg-slate-700/20 transition-colors">
                    <td className="py-2 pr-4 text-slate-500 font-mono">{c.id + 1}</td>
                    <td className="py-2 pr-4 text-white font-semibold">{c.label}</td>
                    <td className="py-2 pr-4 text-slate-300">{c.count.toLocaleString()}</td>
                    <td className="py-2 pr-4 font-bold" style={{ color: c.fake_pct > 60 ? FAKE_COLOR : MUTED }}>{c.fake_pct}%</td>
                    <td className="py-2 pr-4 font-bold" style={{ color: (100 - c.fake_pct) > 60 ? REAL_COLOR : MUTED }}>{(100 - c.fake_pct).toFixed(1)}%</td>
                    <td className="py-2">
                      <div className="w-24 h-2 rounded-full bg-slate-700 overflow-hidden flex">
                        <div className="h-full" style={{ width: `${c.fake_pct}%`, background: FAKE_COLOR }} />
                        <div className="h-full" style={{ width: `${100 - c.fake_pct}%`, background: REAL_COLOR }} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </GlowCard>
      )}
    </div>
  )
}

// ─── ROOT APP ─────────────────────────────────────────────────────────────────
export default function App() {
  const [view, setView] = useState('predict')
  const [health, setHealth] = useState(null)

  useEffect(() => {
    const check = () =>
      fetch(`${API}/health`).then(r => r.json()).then(setHealth).catch(() => setHealth({ status: 'error' }))
    check()
    const id = setInterval(check, 10000)
    return () => clearInterval(id)
  }, [])

  const nav = [
    { id: 'predict', label: 'Analyzer', icon: '🔍' },
    { id: 'dashboard', label: 'Dashboard', icon: '📊' },
    { id: 'search', label: 'Search', icon: '🗂️' },
    { id: 'explainer', label: 'Pipeline', icon: '🧠' },
  ]

  return (
    <div className="min-h-screen bg-slate-950 text-white font-sans">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-slate-950/80 backdrop-blur-md border-b border-slate-800">
        <div className="max-w-6xl mx-auto px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-orange-500 flex items-center justify-center text-white font-black text-sm">T</div>
            <div>
              <div className="font-black text-white tracking-tight">TruthLens</div>
              <div className="text-[10px] text-slate-500 uppercase tracking-widest">Fake News Detector · ADM Mini Project</div>
            </div>
          </div>

          <nav className="flex gap-1">
            {nav.map(n => <NavBtn key={n.id} {...n} active={view === n.id} onClick={setView} />)}
          </nav>

          <div className="flex items-center gap-2">
            <div className={`w-2 h-2 rounded-full ${health?.status === 'ok' ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`} />
            <span className="text-xs text-slate-500">
              {health?.status === 'ok' ? `${health.articles?.toLocaleString()} articles` : 'Offline'}
            </span>
          </div>
        </div>
      </header>

      <main>
        <AnimatePresence mode="wait">
          <motion.div key={view}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}>
            {view === 'predict' && <PredictView />}
            {view === 'dashboard' && <DashboardView />}
            {view === 'search' && <SearchView />}
            {view === 'explainer' && <ExplainerView />}
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  )
}