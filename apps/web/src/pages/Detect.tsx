'use client'

import { useState, useCallback } from 'react'
import { useDocuments, useCreateDetectJob, useDetectJob, useDetectJobs } from '@/hooks/useApi'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Progress } from '@/components/ui/Progress'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/Tabs'
import { cn } from '@/lib/utils'
import {
  Search,
  Loader2,
  CheckCircle,
  AlertCircle,
  FileText,
  AlertTriangle,
  Brain,
  BarChart2,
  Copy,
  Download,
  Type,
  Info,
  Eye,
  EyeOff,
} from 'lucide-react'
import { NavLink } from 'react-router-dom'
import type { DetectionResult } from '@/types/api'
import { countWords } from '@/lib/utils'

// Type guards
function isDetectionResult(result: unknown): result is DetectionResult {
  return (
    typeof result === 'object' &&
    result !== null &&
    'ai_probability' in result &&
    'highlights' in result &&
    'sentence_scores' in result
  )
}

type InputMode = 'document' | 'text'

export function Detect() {
  const [inputMode, setInputMode] = useState<InputMode>('document')
  const [selectedDocId, setSelectedDocId] = useState<string>('')
  const [directText, setDirectText] = useState('')
  const [activeJobId, setActiveJobId] = useState<string | null>(null)
  const [showResult, setShowResult] = useState<string | null>(null)
  const [viewMode, setViewMode] = useState<'overview' | 'highlights' | 'sentences'>('overview')
  const [showHighlightedText, setShowHighlightedText] = useState(false)

  const { data: documents } = useDocuments(100, 0)
  const createMutation = useCreateDetectJob()
  const { data: jobs } = useDetectJobs(20, 0)

  const directTextWordCount = countWords(directText)
  const canSubmit = inputMode === 'document' ? !!selectedDocId : directText.trim().length > 0

  const handleSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault()
    if (!canSubmit) return

    try {
      let job
      if (inputMode === 'document' && selectedDocId) {
        job = await createMutation.mutateAsync({ document_id: selectedDocId })
      } else if (inputMode === 'text' && directText.trim()) {
        job = await createMutation.mutateAsync({ text: directText.trim() })
      } else {
        return
      }
      setActiveJobId(job.job_id)
      setShowResult(null)
      setViewMode('overview')
      setShowHighlightedText(false)
    } catch (error) {
      console.error('Erro ao criar job:', error)
    }
  }, [inputMode, selectedDocId, directText, createMutation])

  const { data: activeJob } = useDetectJob(activeJobId || '')

  const getScoreColor = (score: number) => {
    if (score >= 0.7) return 'text-red-600 bg-red-100 dark:bg-red-900/30 dark:text-red-300'
    if (score >= 0.4) return 'text-yellow-600 bg-yellow-100 dark:bg-yellow-900/30 dark:text-yellow-300'
    return 'text-green-600 bg-green-100 dark:bg-green-900/30 dark:text-green-300'
  }

  const getScoreColorHex = (score: number) => {
    if (score >= 0.7) return '#ef4444'
    if (score >= 0.4) return '#eab308'
    return '#22c55e'
  }

  const getScoreLabel = (score: number) => {
    if (score >= 0.7) return 'Alta probabilidade de IA'
    if (score >= 0.4) return 'Probabilidade moderada'
    return 'Baixa probabilidade de IA'
  }

  const copyResult = (text: string) => {
    navigator.clipboard.writeText(text)
  }

  const downloadResult = (text: string, filename = 'deteccao.txt') => {
    const blob = new Blob([text], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    a.click()
    URL.revokeObjectURL(url)
  }

  const resetForm = () => {
    setActiveJobId(null)
    setShowResult(null)
    if (inputMode === 'text') {
      setDirectText('')
    } else {
      setSelectedDocId('')
    }
  }

  // Render text with highlighted suspicious portions
  const renderHighlightedText = () => {
    if (!activeJob?.result || !isDetectionResult(activeJob.result) || !showHighlightedText) {
      return null
    }
    const result = activeJob.result
    const text = result.highlights[0]?.text ? 'Texto original não disponível no highlight' : 'Texto não disponível'
    // We need the full text to render highlights properly - for now show highlights list
    return null
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2">
            <Search className="text-primary" />
            Detector de IA
          </h1>
          <p className="text-muted-foreground">Estime a probabilidade de um texto ter sido gerado por IA</p>
        </div>
        <NavLink to="/documents">
          <Button variant="outline">
            <FileText className="h-4 w-4 mr-2" />
            Gerenciar Documentos
          </Button>
        </NavLink>
      </div>

      {/* Info Banner for First-time Users */}
      {jobs?.length === 0 && (
        <div className="p-4 rounded-lg border bg-blue-50 border-blue-200 dark:bg-blue-900/20 dark:border-blue-800">
          <div className="flex items-start gap-3">
            <Info className="h-5 w-5 text-blue-600 dark:text-blue-400 mt-0.5 shrink-0" />
            <div className="text-sm text-blue-800 dark:text-blue-200">
              <p className="font-medium">Bem-vindo ao Detector de IA!</p>
              <p className="mt-1">Selecione um documento ou cole o texto diretamente. O custo é <strong>0,5 crédito por palavra</strong>. O detector analisa perplexidade e burstiness — use como apoio, não como veredito final.</p>
            </div>
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Input Form */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Nova Detecção</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Input Mode Tabs */}
              <Tabs value={inputMode} onValueChange={(v) => setInputMode(v as InputMode)} className="w-full">
                <TabsList className="grid w-full grid-cols-2">
                  <TabsTrigger value="document">
                    <FileText className="h-4 w-4 mr-2" />
                    Documento
                  </TabsTrigger>
                  <TabsTrigger value="text">
                    <Type className="h-4 w-4 mr-2" />
                    Texto Direto
                  </TabsTrigger>
                </TabsList>

                {/* Document Mode */}
                <TabsContent value="document" className="space-y-4 pt-4">
                  <div>
                    <label className="block text-sm font-medium mb-2">Selecione um documento</label>
                    <div className="relative">
                      <select
                        value={selectedDocId}
                        onChange={(e) => setSelectedDocId(e.target.value)}
                        disabled={documents?.items.length === 0}
                        className="w-full appearance-none bg-background border border-input rounded-md px-3 py-2 pr-10 text-sm focus:outline-none focus:ring-2 focus:ring-ring focus:border-transparent disabled:opacity-50"
                      >
                        <option value="">Selecione um documento...</option>
                        {documents?.items.map((doc) => (
                          <option key={doc.id} value={doc.id}>
                            {doc.filename} ({doc.word_count.toLocaleString('pt-BR')} palavras)
                          </option>
                        ))}
                      </select>
                      <FileText className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                    </div>
                    {documents?.items.length === 0 ? (
                      <p className="text-xs text-muted-foreground mt-1">
                        Nenhum documento enviado. <NavLink to="/documents" className="underline hover:text-primary">Envie um agora</NavLink>
                      </p>
                    ) : (
                      <p className="text-xs text-muted-foreground mt-1">
                        Ou <NavLink to="/documents" className="underline hover:text-primary">envie um novo documento</NavLink>
                      </p>
                    )}
                  </div>
                </TabsContent>

                {/* Direct Text Mode */}
                <TabsContent value="text" className="space-y-4 pt-4">
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label className="block text-sm font-medium">Cole seu texto aqui</label>
                      <span className="text-xs text-muted-foreground">
                        {directTextWordCount.toLocaleString('pt-BR')} palavra{directTextWordCount !== 1 ? 's' : ''}
                      </span>
                    </div>
                    <textarea
                      value={directText}
                      onChange={(e) => setDirectText(e.target.value)}
                      placeholder="Cole aqui o texto que deseja analisar...&#10;&#10;Dica: funciona melhor com textos de 100+ palavras."
                      className="min-h-[200px] w-full font-mono text-sm rounded-md border border-input bg-background px-3 py-2 focus:outline-none focus:ring-2 focus:ring-ring focus:border-transparent"
                      rows={10}
                    />
                    <p className="text-xs text-muted-foreground mt-1">
                      Mínimo 50 palavras para melhor resultado. Textos muito curtos têm baixa confiança.
                    </p>
                  </div>
                </TabsContent>
              </Tabs>

              {/* Credit Estimate */}
              <div className="p-3 rounded-lg bg-accent/50 border">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Custo estimado:</span>
                  <span className="font-medium tabular-nums">
                    {(inputMode === 'document'
                      ? (documents?.items.find(d => d.id === selectedDocId)?.word_count ?? 0)
                      : directTextWordCount) * 0.5
                    } créditos
                  </span>
                </div>
              </div>

              {/* Submit */}
              <Button type="submit" disabled={createMutation.isPending || !canSubmit} className="w-full" size="lg">
                {createMutation.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Analisando...
                  </>
                ) : (
                  <>
                    <Search className="h-4 w-4 mr-2" />
                    Detectar IA
                  </>
                )}
              </Button>
            </form>

            {/* Active Job Polling */}
            {activeJobId && activeJob && (
              <div className="mt-6 p-4 rounded-lg border bg-accent/50 animate-in slide-in-from-top-2">
                <div className="flex items-center gap-3">
                  <div className={cn(
                    "h-8 w-8 rounded-full flex items-center justify-center",
                    activeJob.status === 'running' && 'animate-spin'
                  )}>
                    {activeJob.status === 'running' ? (
                      <Loader2 className="h-4 w-4" />
                    ) : activeJob.status === 'done' ? (
                      <CheckCircle className="h-4 w-4 text-green-600" />
                    ) : (
                      <AlertCircle className="h-4 w-4 text-red-600" />
                    )}
                  </div>
                  <div className="flex-1">
                    <p className="font-medium">
                      {activeJob.status === 'running' ? 'Analisando texto...' :
                       activeJob.status === 'done' ? 'Análise concluída!' : 'Falhou'}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      Job ID: {activeJobId.slice(0, 8)}... {activeJob.status === 'running' && '(pode levar alguns segundos)'}
                    </p>
                  </div>
                </div>
                {activeJob.status === 'done' && (
                  <Button
                    variant="outline"
                    className="mt-3 w-full sm:w-auto"
                    onClick={() => setShowResult(activeJobId)}
                  >
                    Ver Relatório
                  </Button>
                )}
                {activeJob.status === 'failed' && (
                  <div className="mt-3 p-3 rounded bg-red-50 border border-red-200 text-red-800 text-sm">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="h-4 w-4" />
                      <span>Falha na análise. Tente novamente ou entre em contato se persistir.</span>
                    </div>
                    {activeJob.error && (
                      <p className="mt-1 font-mono text-xs">{activeJob.error}</p>
                    )}
                    <Button variant="outline" size="sm" className="mt-2" onClick={resetForm}>
                      Tentar Novamente
                    </Button>
                  </div>
                )}
              </div>
            )}

            {/* Result Display */}
            {showResult && activeJob?.result && isDetectionResult(activeJob.result) && (
              <div className="mt-6 animate-in fade-in">
                {(() => {
                  const result = activeJob.result
                  const aiScore = activeJob.ai_score ?? 0
                  const confidence = activeJob.confidence ?? 0
                  return (
                    <>
                      <div className="flex items-center justify-between mb-4">
                        <h3 className="font-medium flex items-center gap-2">
                          <BarChart2 className="h-5 w-5 text-primary" />
                          Relatório de Detecção
                        </h3>
                        <div className="flex items-center gap-2">
                          <Tabs value={viewMode} onValueChange={(v) => setViewMode(v as 'overview' | 'highlights' | 'sentences')} className="hidden sm:flex">
                            <TabsList>
                              <TabsTrigger value="overview">
                                <BarChart2 className="h-3.5 w-3.5 mr-1.5" />
                                Visão Geral
                              </TabsTrigger>
                              <TabsTrigger value="highlights">
                                <AlertTriangle className="h-3.5 w-3.5 mr-1.5" />
                                Destaques
                              </TabsTrigger>
                              <TabsTrigger value="sentences">
                                <FileText className="h-3.5 w-3.5 mr-1.5" />
                                Sentenças
                              </TabsTrigger>
                            </TabsList>
                          </Tabs>
                          <div className="flex gap-1">
                            <Button variant="ghost" size="icon" onClick={() => copyResult(JSON.stringify(result, null, 2))} title="Copiar JSON">
                              <Copy className="h-4 w-4" />
                            </Button>
                            <Button variant="ghost" size="icon" onClick={() => downloadResult(
                              `Detector de IA - Relatório\n\nProbabilidade de IA: ${(aiScore * 100).toFixed(1)}%\nConfiança: ${(confidence * 100).toFixed(1)}%\n\n---\n\n${result.sentence_scores?.map(s => `[${(s.score * 100).toFixed(0)}%] ${s.text}`).join('\n') || ''}`
                            )} title="Baixar relatório .txt">
                              <Download className="h-4 w-4" />
                            </Button>
                            <Button variant="ghost" size="icon" onClick={resetForm} title="Nova análise">
                              <Loader2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      </div>

                      {/* Score Card - always visible at top */}
                      <Card className={cn("border-2 mb-4", aiScore > 0.7 ? 'border-red-500/50' : aiScore > 0.4 ? 'border-yellow-500/50' : 'border-green-500/50')}>
                        <CardContent className="p-6">
                          <div className="grid gap-4 md:grid-cols-3 items-center">
                            <div className="text-center">
                              <div className="text-4xl font-bold" style={{ color: getScoreColorHex(aiScore) }}>
                                {(aiScore * 100).toFixed(1)}%
                              </div>
                              <p className="text-sm text-muted-foreground">Probabilidade de IA</p>
                            </div>
                            <div className="text-center border-x border-y-0 md:border-l">
                              <Progress value={aiScore * 100} className="h-4" color={getScoreColorHex(aiScore)} />
                              <p className="text-sm text-muted-foreground mt-1">Score</p>
                            </div>
                            <div className="text-center">
                              <Badge
                                variant={aiScore > 0.7 ? 'destructive' : aiScore > 0.4 ? 'warning' : 'success'}
                                className="text-lg px-3 py-1"
                              >
                                {getScoreLabel(aiScore)}
                              </Badge>
                              <p className="text-sm text-muted-foreground mt-1">
                                Confiança: {(confidence * 100).toFixed(1)}%
                              </p>
                            </div>
                          </div>
                          <div className="mt-4 p-3 rounded-lg bg-accent/50 text-sm text-muted-foreground">
                            <AlertTriangle className="h-4 w-4 inline mr-1" />
                            <strong>Importante:</strong> Este detector indica probabilidade, não certeza. Falsos positivos ocorrem.
                            Textos técnicos, formais ou muito curtos podem ter scores elevados incorretamente.
                          </div>
                        </CardContent>
                      </Card>

                      {viewMode === 'overview' && (
                        <div className="grid gap-4 sm:grid-cols-2">
                          {/* How it works */}
                          <Card>
                            <CardHeader>
                              <CardTitle className="flex items-center gap-2">
                                <Brain className="h-5 w-5 text-primary" />
                                Como Funciona
                              </CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-3 text-sm">
                              <div className="p-3 rounded-lg bg-blue-50 border border-blue-100">
                                <p className="font-medium text-blue-800 mb-1">Perplexidade</p>
                                <p className="text-blue-700">Mede o quão "surpreso" o modelo fica com cada palavra. Textos de IA têm perplexidade baixa (mais previsíveis).</p>
                              </div>
                              <div className="p-3 rounded-lg bg-purple-50 border border-purple-100">
                                <p className="font-medium text-purple-800 mb-1">Burstiness (Variabilidade)</p>
                                <p className="text-purple-700">Mede a variação no comprimento e estrutura das sentenças. Humanos variam mais; IA tende a ser uniforme.</p>
                              </div>
                              <div className="p-3 rounded-lg bg-orange-50 border border-orange-100">
                                <p className="font-medium text-orange-800 mb-1">Heurísticas Adicionais</p>
                                <p className="text-orange-700">Repetição de n-gramas, diversidade de conectivos, variação de início de sentença.</p>
                              </div>
                            </CardContent>
                          </Card>

                          {/* Stats */}
                          <Card>
                            <CardHeader>
                              <CardTitle className="flex items-center gap-2">
                                <BarChart2 className="h-5 w-5 text-primary" />
                                Estatísticas
                              </CardTitle>
                            </CardHeader>
                            <CardContent>
                              <div className="grid gap-4 sm:grid-cols-3 text-sm">
                                <div className="p-3 rounded-lg bg-accent/50">
                                  <p className="text-muted-foreground">Palavras analisadas</p>
                                  <p className="font-bold tabular-nums">{activeJob.words_processed?.toLocaleString('pt-BR')}</p>
                                </div>
                                <div className="p-3 rounded-lg bg-accent/50">
                                  <p className="text-muted-foreground">Créditos cobrados</p>
                                  <p className="font-bold tabular-nums">{activeJob.credits_charged}</p>
                                </div>
                                <div className="p-3 rounded-lg bg-accent/50">
                                  <p className="text-muted-foreground">Sentenças analisadas</p>
                                  <p className="font-bold tabular-nums">{result.sentence_scores?.length ?? 0}</p>
                                </div>
                              </div>
                              {result.highlights && result.highlights.length > 0 && (
                                <div className="mt-4 p-3 rounded-lg bg-yellow-50 border border-yellow-100">
                                  <div className="flex items-center gap-2">
                                    <AlertTriangle className="h-4 w-4 text-yellow-600" />
                                    <span className="text-sm font-medium text-yellow-800">
                                      {result.highlights.length} trecho{result.highlights.length !== 1 ? 's' : ''} suspeito{result.highlights.length !== 1 ? 's' : ''} identificado{result.highlights.length !== 1 ? 's' : ''}
                                    </span>
                                  </div>
                                  <p className="text-xs text-yellow-700 mt-1">Veja a aba "Destaques" para detalhes</p>
                                </div>
                              )}
                            </CardContent>
                          </Card>
                        </div>
                      )}

                      {viewMode === 'highlights' && (
                        <Card>
                          <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                              <AlertTriangle className="h-5 w-5 text-yellow-600" />
                              Trechos Suspeitos ({result.highlights?.length ?? 0})
                            </CardTitle>
                          </CardHeader>
                          <CardContent>
                            {result.highlights && result.highlights.length > 0 ? (
                              <div className="space-y-3 max-h-[60vh] overflow-auto">
                                {result.highlights.map((h: any, i: number) => (
                                  <div key={i} className="p-4 rounded-lg border bg-yellow-50 dark:bg-yellow-900/20">
                                    <div className="flex flex-wrap items-center gap-2 mb-2">
                                      <Badge
                                        variant="outline"
                                        className="text-xs"
                                        style={{ borderColor: getScoreColorHex(h.score), color: getScoreColorHex(h.score) }}
                                      >
                                        Score: {(h.score * 100).toFixed(1)}%
                                      </Badge>
                                      <span className="text-xs text-muted-foreground">{h.reason}</span>
                                      <span className="text-xs text-muted-foreground">Posição: {h.start}–{h.end}</span>
                                    </div>
                                    <p className="text-sm font-mono bg-background p-3 rounded border whitespace-pre-wrap">{h.text || 'Trecho destacado'}</p>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <div className="text-center py-12 text-muted-foreground">
                                <CheckCircle className="h-12 w-12 mx-auto mb-4 text-green-500" />
                                <p className="font-medium">Nenhum trecho suspeito identificado</p>
                                <p className="text-sm mt-1">O texto não apresenta padrões típicos de geração por IA nas heurísticas analisadas.</p>
                              </div>
                            )}
                          </CardContent>
                        </Card>
                      )}

                      {viewMode === 'sentences' && (
                        <Card>
                          <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                              <FileText className="h-5 w-5 text-primary" />
                              Análise por Sentença ({result.sentence_scores?.length ?? 0})
                            </CardTitle>
                          </CardHeader>
                          <CardContent>
                            <div className="space-y-2 max-h-[60vh] overflow-auto">
                              {result.sentence_scores && result.sentence_scores.length > 0 ? (
                                result.sentence_scores.map((s: any, i: number) => (
                                  <div key={i} className="p-3 rounded-lg border hover:bg-accent/50 transition-colors">
                                    <div className="flex items-start gap-3">
                                      <div className="flex items-center gap-2 shrink-0">
                                        <div className="w-20 h-2 rounded bg-muted">
                                          <div
                                            className="h-full rounded"
                                            style={{
                                              width: `${(s.score * 100).toFixed(0)}%`,
                                              backgroundColor: getScoreColorHex(s.score)
                                            }}
                                          />
                                        </div>
                                        <span className={cn("text-xs font-mono w-12 text-right", getScoreColor(s.score).split(' ')[0])}>
                                          {(s.score * 100).toFixed(0)}%
                                        </span>
                                      </div>
                                      <p className="text-sm flex-1 min-w-0 leading-relaxed">{s.text}</p>
                                    </div>
                                  </div>
                                ))
                              ) : (
                                <div className="text-center py-8 text-muted-foreground">
                                  <Info className="h-10 w-10 mx-auto mb-2 opacity-50" />
                                  <p>Nenhuma sentença disponível para análise.</p>
                                </div>
                              )}
                            </div>
                          </CardContent>
                        </Card>
                      )}
                    </>
                  )
                })()}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Recent Jobs Sidebar */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Search className="h-5 w-5" />
              Recentes
            </CardTitle>
          </CardHeader>
          <CardContent>
            {jobs?.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <Search className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p className="text-sm">Nenhuma detecção ainda</p>
                <p className="text-xs mt-1">Sua primeira análise aparecerá aqui</p>
              </div>
            ) : (
              <div className="space-y-2">
                {jobs?.slice(0, 10).map((job) => (
                  <NavLink key={job.id} to={`/detect/${job.id}`} className="block">
                    <div className="p-3 rounded-lg border hover:bg-accent/50 transition-colors">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium truncate">
                          {job.document_id ? `Doc: ${job.document_id.slice(0, 8)}...` : 'Texto direto'}
                        </span>
                        <Badge
                          variant={
                            job.status === 'done' ? 'success' :
                            job.status === 'running' ? 'warning' :
                            job.status === 'failed' ? 'destructive' : 'default'
                          }
                          className="text-xs"
                        >
                          {job.status === 'done' ? 'Concluído' :
                           job.status === 'running' ? 'Processando' :
                           job.status === 'failed' ? 'Falhou' : 'Pendente'}
                        </Badge>
                      </div>
                      {job.ai_score !== null && job.ai_score !== undefined && (
                        <div className="mt-2 flex items-center gap-2">
                          <Progress value={job.ai_score * 100} className="flex-1 h-1.5" color={getScoreColorHex(job.ai_score)} />
                          <span className={cn("text-xs font-medium", getScoreColor(job.ai_score))}>
                            {(job.ai_score * 100).toFixed(0)}%
                          </span>
                        </div>
                      )}
                      <div className="flex items-center gap-2 text-xs text-muted-foreground mt-1">
                        <span>{job.words_processed?.toLocaleString('pt-BR')} palavras</span>
                        <span>•</span>
                        <span>{job.credits_charged} créditos</span>
                      </div>
                    </div>
                  </NavLink>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}