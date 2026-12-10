'use client'

import { useState, useCallback, useRef, useEffect } from 'react'
import { useDocuments, useCreateHumanizeJob, useHumanizeJob, useHumanizeJobs } from '@/hooks/useApi'
import { documentService } from '@/services/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Textarea } from '@/components/ui/Textarea'
import { cn } from '@/lib/utils'
import {
  Bot,
  Loader2,
  CheckCircle,
  AlertCircle,
  Copy,
  Download,
  FileText,
  Type,
  ClipboardCheck,
  ArrowRightLeft,
  Sparkles,
  Info,
  AlertTriangle,
  Upload,
  X,
  Check,
} from 'lucide-react'
import { NavLink } from 'react-router-dom'
import type { HumanizeResult } from '@/types/api'
import { countWords } from '@/lib/utils'

// Type guards
function isHumanizeResult(result: unknown): result is HumanizeResult {
  return (
    typeof result === 'object' &&
    result !== null &&
    'output_text' in result &&
    'changes' in result
  )
}

type Tone = 'academico' | 'neutro' | 'informal'
type InputMode = 'document' | 'text'

const tones: { value: Tone; label: string; description: string; icon: React.ReactNode }[] = [
  { value: 'academico', label: 'Acadêmico', description: 'Formal, técnico, adequado para papers e TCCs', icon: <ClipboardCheck className="h-4 w-4" /> },
  { value: 'neutro', label: 'Neutro', description: 'Equilibrado, claro, serve para geral', icon: <ArrowRightLeft className="h-4 w-4" /> },
  { value: 'informal', label: 'Informal', description: 'Mais solto, próximo da fala, para blogs e redes', icon: <Sparkles className="h-4 w-4" /> },
]

// File validation constants
const ACCEPTED_FILE_TYPES = [
  '.txt',
  '.docx',
  '.pdf',
  'text/plain',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/pdf',
]
const MAX_FILE_SIZE = 10 * 1024 * 1024 // 10 MB - zip bomb protection
const MIN_DIRECT_TEXT_WORDS = 50
const MAX_DIRECT_TEXT_WORDS = 5000

function validateFile(file: File): string | null {
  const isValidType = ACCEPTED_FILE_TYPES.some(
    (t) => file.type === t || file.name.toLowerCase().endsWith(t)
  )
  if (!isValidType) {
    return 'Apenas arquivos .txt, .docx e .pdf são aceitos'
  }
  if (file.size > MAX_FILE_SIZE) {
    return 'Arquivo muito grande (máx. 10 MB) — proteção contra zip bomb'
  }
  if (file.size === 0) {
    return 'Arquivo vazio'
  }
  return null
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function Humanize() {
  const [inputMode, setInputMode] = useState<InputMode>('document')
  const [selectedDocId, setSelectedDocId] = useState<string>('')
  const [directText, setDirectText] = useState('')
  const [tone, setTone] = useState<Tone>('academico')
  const [paid, setPaid] = useState(true)
  const [activeJobId, setActiveJobId] = useState<string | null>(null)
  const [showResult, setShowResult] = useState<string | null>(null)
  const [viewMode, setViewMode] = useState<'result' | 'compare'>('result')

  // File upload state
  const [uploadedFile, setUploadedFile] = useState<File | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Direct text modal state
  const [isDirectTextModalOpen, setIsDirectTextModalOpen] = useState(false)
  const [modalText, setModalText] = useState('')
  const [modalWordCount, setModalWordCount] = useState(0)

  // Local job state to prevent flicker when switching jobs
  const [activeJobData, setActiveJobData] = useState<typeof activeJob | null>(null)

  const { data: documents } = useDocuments(100, 0)
  const createMutation = useCreateHumanizeJob()
  const { data: jobs } = useHumanizeJobs(20, 0)

  const directTextWordCount = countWords(directText)
  const canSubmit = inputMode === 'document' ? !!selectedDocId || !!uploadedFile : directText.trim().length > 0

  // Poll for active job - update local state when data arrives
  const { data: activeJob, isLoading: jobLoading } = useHumanizeJob(activeJobId || '')

  // Sync query data to local state (keeps showing last known state during fetch)
  useEffect(() => {
    if (activeJob) {
      setActiveJobData(activeJob)
    }
  }, [activeJob])

  // Don't render job polling UI until we have a job ID and data is loading/loaded
  const shouldShowJobPolling = activeJobId && (jobLoading || activeJob || activeJobData)

  const handleSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault()
    if (!canSubmit) return

    try {
      let job
      if (inputMode === 'document') {
        if (uploadedFile) {
          // Upload the file first
          const doc = await documentService.upload(uploadedFile)
          job = await createMutation.mutateAsync({ document_id: doc.id, tone, paid })
          setUploadedFile(null)
          setFileError(null)
        } else if (selectedDocId) {
          job = await createMutation.mutateAsync({ document_id: selectedDocId, tone, paid })
        } else {
          return
        }
      } else if (inputMode === 'text' && directText.trim()) {
        job = await createMutation.mutateAsync({ text: directText.trim(), tone, paid })
      } else {
        return
      }
      console.log('Job created:', job)
      // Immediately set a pending state so UI shows something
      setActiveJobData({
        id: job.job_id,
        status: 'queued',
        words_processed: 0,
        credits_charged: 0,
        params: { tone, paid },
        result: null,
        error: null,
        created_at: new Date().toISOString(),
        started_at: null,
        finished_at: null,
        document_id: inputMode === 'document' ? (uploadedFile ? null : selectedDocId) : null,
        user_id: '',
        kind: 'humanize',
        ai_score: null,
        confidence: null,
        input_text: '',
      })
      setActiveJobId(job.job_id)
      setShowResult(null)
      setViewMode('result')
    } catch (error) {
      console.error('Erro ao criar job:', error)
    }
  }, [inputMode, selectedDocId, uploadedFile, directText, tone, paid, createMutation])

  const uploadFile = async (file: File) => {
    const error = validateFile(file)
    if (error) {
      setFileError(error)
      return
    }
    setFileError(null)
    setUploadedFile(file)
    setSelectedDocId('')
  }

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      uploadFile(file)
    }
    if (e.target) e.target.value = ''
  }

  const handleDrag = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
  }, [])

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    const file = e.dataTransfer.files[0]
    if (file) {
      uploadFile(file)
    }
  }, [])

  const removeUploadedFile = () => {
    setUploadedFile(null)
    setFileError(null)
  }

  const openDirectTextModal = () => {
    setModalText(directText)
    setModalWordCount(directTextWordCount)
    setIsDirectTextModalOpen(true)
  }

  const handleModalTextChange = (text: string) => {
    const wordCount = countWords(text)
    setModalText(text)
    setModalWordCount(wordCount)
  }

  const confirmDirectText = () => {
    if (modalWordCount < MIN_DIRECT_TEXT_WORDS) {
      alert(`Mínimo de ${MIN_DIRECT_TEXT_WORDS} palavras para melhor resultado`)
      return
    }
    if (modalWordCount > MAX_DIRECT_TEXT_WORDS) {
      alert(`Máximo de ${MAX_DIRECT_TEXT_WORDS.toLocaleString('pt-BR')} palavras`)
      return
    }
    setDirectText(modalText)
    setIsDirectTextModalOpen(false)
  }

  const resetForm = () => {
    setActiveJobId(null)
    setShowResult(null)
    setActiveJobData(null)
    if (inputMode === 'text') {
      setDirectText('')
    } else {
      setSelectedDocId('')
      setUploadedFile(null)
      setFileError(null)
    }
  }

  const copyResult = (text: string) => {
    navigator.clipboard.writeText(text)
  }

  const downloadResult = (text: string, filename = 'humanizado.txt') => {
    const blob = new Blob([text], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <>
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2">
            <Bot className="text-primary" />
            Humanizador
          </h1>
          <p className="text-muted-foreground">Reescreva textos gerados por IA para soar natural e pessoal</p>
        </div>
      </div>

      {/* Info Banner for First-time Users */}
      {jobs?.length === 0 && (
        <div className="p-4 rounded-lg border bg-blue-50 border-blue-200 dark:bg-blue-900/20 dark:border-blue-800">
          <div className="flex items-start gap-3">
            <Info className="h-5 w-5 text-blue-600 dark:text-blue-400 mt-0.5 shrink-0" />
            <div className="text-sm text-blue-800 dark:text-blue-200">
              <p className="font-medium">Bem-vindo ao Humanizador!</p>
              <p className="mt-1">Cole seu texto diretamente ou envie um arquivo (.txt, .docx, .pdf). O custo é <strong>1 crédito por palavra</strong> (modelo pago) ou <strong>0,5 crédito por palavra</strong> (modelo gratuito).</p>
            </div>
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Input Form */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Nova Humanização</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Input Mode Buttons */}
              <div className="flex gap-3" role="group" aria-label="Modo de entrada">
                <button
                  type="button"
                  onClick={() => setInputMode('document')}
                  className={cn(
                    "flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-lg border-2 text-sm font-medium transition-all",
                    inputMode === 'document'
                      ? "border-primary bg-primary/5 text-primary"
                      : "border-input hover:border-primary/50 text-muted-foreground"
                  )}
                >
                  <FileText className="h-4 w-4" />
                  Documento
                </button>
                <button
                  type="button"
                  onClick={openDirectTextModal}
                  className={cn(
                    "flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-lg border-2 text-sm font-medium transition-all",
                    inputMode === 'text'
                      ? "border-primary bg-primary/5 text-primary"
                      : "border-input hover:border-primary/50 text-muted-foreground"
                  )}
                >
                  <Type className="h-4 w-4" />
                  Texto Direto
                </button>
              </div>

              {/* Document Mode */}
              {inputMode === 'document' && (
                <div className="space-y-4">
                  {/* Upload Zone */}
                  <div
                    className={cn(
                      "border-2 rounded-lg p-6 transition-all",
                      uploadedFile ? "border-primary/50 bg-primary/5" : "border-dashed hover:border-primary/50"
                    )}
                    onDragEnter={handleDrag}
                    onDragLeave={handleDrag}
                    onDragOver={handleDrag}
                    onDrop={handleDrop}
                    onClick={() => !uploadedFile && fileInputRef.current?.click()}
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept={ACCEPTED_FILE_TYPES.join(',')}
                      onChange={handleFileSelect}
                      className="hidden"
                    />
                    {uploadedFile ? (
                      <div className="flex items-center gap-4">
                        <div className="h-12 w-12 rounded-lg bg-primary/10 flex items-center justify-center">
                          <FileText className="h-6 w-6 text-primary" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-medium truncate">{uploadedFile.name}</p>
                          <p className="text-sm text-muted-foreground">{formatFileSize(uploadedFile.size)}</p>
                        </div>
                        <Button variant="ghost" size="icon" onClick={removeUploadedFile}>
                          <X className="h-5 w-5" />
                        </Button>
                      </div>
                    ) : (
                      <div className="text-center">
                        <Upload className="h-10 w-10 mx-auto text-muted-foreground/30 mb-3" />
                        <p className="text-sm text-muted-foreground mb-2">
                          Arraste um arquivo .txt, .docx ou .pdf aqui, ou clique para selecionar
                        </p>
                        <p className="text-xs text-muted-foreground">Máximo 10 MB (proteção contra zip bomb)</p>
                      </div>
                    )}
                    {fileError && (
                      <p className="text-sm text-red-600 mt-3 text-center">{fileError}</p>
                    )}
                  </div>

                  {/* Or select existing document */}
                  {(documents?.items?.length ?? 0) > 0 && (
                    <div className="relative">
                      <label className="block text-sm font-medium mb-2">Ou selecione um documento existente</label>
                      <select
                        value={selectedDocId}
                        onChange={(e) => {
                          setSelectedDocId(e.target.value)
                          setUploadedFile(null)
                          setFileError(null)
                        }}
                        className="w-full appearance-none bg-background border border-input rounded-md px-3 py-2 pr-10 text-sm focus:outline-none focus:ring-2 focus:ring-ring focus:border-transparent"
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
                  )}
                </div>
              )}

              {/* Direct Text Mode - shows summary when text exists */}
              {inputMode === 'text' && directText && (
                <div className="p-4 rounded-lg border bg-accent/50">
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-medium">Texto pronto para humanização</span>
                    <span className="text-xs text-muted-foreground">
                      {directTextWordCount.toLocaleString('pt-BR')} palavra{directTextWordCount !== 1 ? 's' : ''}
                    </span>
                  </div>
                  <p className="text-sm text-muted-foreground line-clamp-2 font-mono">{directText.slice(0, 200)}{directText.length > 200 ? '...' : ''}</p>
                  <Button type="button" variant="ghost" size="sm" className="mt-2" onClick={openDirectTextModal}>
                    Editar texto
                  </Button>
                </div>
              )}

              {/* Tone Selection */}
              <div>
                <label className="block text-sm font-medium mb-2">Tom de Voz</label>
                <div className="grid gap-3 sm:grid-cols-3">
                  {tones.map((t) => (
                    <button
                      key={t.value}
                      type="button"
                      onClick={() => setTone(t.value)}
                      className={cn(
                        "relative p-4 rounded-lg border-2 text-left transition-all",
                        tone === t.value
                          ? "border-primary bg-primary/5"
                          : "border-input hover:border-primary/50"
                      )}
                    >
                      <input
                        type="radio"
                        name="tone"
                        value={t.value}
                        checked={tone === t.value}
                        onChange={() => setTone(t.value)}
                        className="sr-only"
                      />
                      <div className="flex items-center gap-2">
                        <span className="text-primary">{t.icon}</span>
                        <div className="font-medium">{t.label}</div>
                      </div>
                      <div className="text-sm text-muted-foreground mt-1">{t.description}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Model Selection */}
              <div>
                <label className="block text-sm font-medium mb-2">Modelo</label>
                <div className="flex items-center gap-4">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={paid}
                      onChange={(e) => setPaid(e.target.checked)}
                      className="h-4 w-4 rounded border-input text-primary focus:ring-primary"
                    />
                    <span className="text-sm">Usar modelo pago (Sonnet 5) — melhor qualidade</span>
                  </label>
                  {!paid && (
                    <Badge variant="outline" className="text-xs">
                      Gratuito: Haiku 4.5
                    </Badge>
                  )}
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  Modelo pago: 1 crédito/palavra • Modelo gratuito: 0,5 crédito/palavra
                </p>
              </div>

              {/* Credit Estimate */}
              <div className="p-3 rounded-lg bg-accent/50 border">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Custo estimado:</span>
                  <span className="font-medium tabular-nums">
                    {(() => {
                      let words = 0
                      if (inputMode === 'document') {
                        if (uploadedFile) {
                          // For uploaded files, we can't know word count until processed
                          words = 0 // Will show after upload
                        } else {
                          words = documents?.items.find(d => d.id === selectedDocId)?.word_count ?? 0
                        }
                      } else {
                        words = directTextWordCount
                      }
                      return words > 0 ? words * (paid ? 1 : 0.5) : '—'
                    })()} créditos
                  </span>
                </div>
                {inputMode === 'document' && uploadedFile && (
                  <p className="text-xs text-muted-foreground mt-1">Custo final calculado após processamento do arquivo</p>
                )}
              </div>

              {/* Submit */}
              <Button type="submit" disabled={createMutation.isPending || !canSubmit} className="w-full" size="lg">
                {createMutation.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Enfileirando...
                  </>
                ) : (
                  <>
                    <Bot className="h-4 w-4 mr-2" />
                    Humanizar Texto
                  </>
                )}
              </Button>
            </form>

            {/* Active Job Polling */}
            {shouldShowJobPolling && (
              <div className="mt-6 p-4 rounded-lg border bg-accent/50 animate-in slide-in-from-top-2">
                {(() => {
                  const job = activeJobData ?? activeJob
                  // Loading state - only show if we don't have any data yet
                  if (!job && jobLoading) {
                    return (
                      <div className="flex items-center gap-3">
                        <Loader2 className="h-8 w-8 animate-spin text-primary" />
                        <div>
                          <p className="font-medium">Carregando status do job...</p>
                          <p className="text-sm text-muted-foreground">Job ID: {activeJobId!.slice(0, 8)}...</p>
                        </div>
                      </div>
                    )
                  }
                  // No job data at all (shouldn't happen with shouldShowJobPolling, but safety)
                  if (!job) {
                    return null
                  }
                  return (
                    <>
                      <div className="flex items-center gap-3">
                        <div className={cn(
                          "h-8 w-8 rounded-full flex items-center justify-center",
                          job.status === 'running' && 'animate-spin'
                        )}>
                          {job.status === 'running' ? (
                            <Loader2 className="h-4 w-4" />
                          ) : job.status === 'done' ? (
                            <CheckCircle className="h-4 w-4 text-green-600" />
                          ) : job.status === 'failed' ? (
                            <AlertCircle className="h-4 w-4 text-red-600" />
                          ) : (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          )}
                        </div>
                        <div className="flex-1">
                          <p className="font-medium">
                            {job.status === 'running' ? 'Processando...' :
                             job.status === 'done' ? 'Concluído!' :
                             job.status === 'failed' ? 'Falhou' : 'Na fila...'}
                          </p>
                          <p className="text-sm text-muted-foreground">
                            Job ID: {activeJobId!.slice(0, 8)}... {job.status === 'running' && '(pode levar alguns segundos)'}
                          </p>
                        </div>
                      </div>
                      {job.status === 'done' && (
                        <Button
                          variant="outline"
                          className="mt-3 w-full sm:w-auto"
                          onClick={() => setShowResult(activeJobId!)}
                        >
                          Ver Resultado
                        </Button>
                      )}
                      {job.status === 'failed' && (
                        <div className="mt-3 p-3 rounded bg-red-50 border border-red-200 text-red-800 text-sm">
                          <div className="flex items-center gap-2">
                            <AlertTriangle className="h-4 w-4" />
                            <span>Falha no processamento. Tente novamente ou entre em contato se persistir.</span>
                          </div>
                          {job.error && (
                            <p className="mt-1 font-mono text-xs">{job.error}</p>
                          )}
                          <Button variant="outline" size="sm" className="mt-2" onClick={resetForm}>
                            Tentar Novamente
                          </Button>
                        </div>
                      )}
                    </>
                  )
                })()}
              </div>
            )}

            {/* Result Display */}
            {showResult && activeJobData?.result && isHumanizeResult(activeJobData.result) && (
              <div className="mt-6 animate-in fade-in">
                {(() => {
                  const result = activeJobData!.result
                  return (
                    <>
                      <div className="flex items-center justify-between mb-4">
                        <h3 className="font-medium flex items-center gap-2">
                          <Sparkles className="h-5 w-5 text-primary" />
                          Resultado da Humanização
                        </h3>
                        <div className="flex items-center gap-2">
                          {/* View mode toggle - simple buttons instead of Tabs to avoid flicker */}
                          <div className="hidden sm:flex items-center gap-1 rounded-lg bg-muted p-1">
                            <button
                              type="button"
                              onClick={() => setViewMode('result')}
                              className={cn(
                                "px-3 py-1.5 text-sm font-medium rounded-md transition-all",
                                viewMode === 'result'
                                  ? "bg-background text-foreground shadow-sm"
                                  : "text-muted-foreground hover:text-foreground"
                              )}
                            >
                              <Type className="h-3.5 w-3.5 mr-1.5" />
                              Resultado
                            </button>
                            <button
                              type="button"
                              onClick={() => setViewMode('compare')}
                              className={cn(
                                "px-3 py-1.5 text-sm font-medium rounded-md transition-all",
                                viewMode === 'compare'
                                  ? "bg-background text-foreground shadow-sm"
                                  : "text-muted-foreground hover:text-foreground"
                              )}
                            >
                              <ArrowRightLeft className="h-3.5 w-3.5 mr-1.5" />
                              Comparar
                            </button>
                          </div>
                          <div className="flex gap-1">
                            <Button variant="ghost" size="icon" onClick={() => copyResult(result.output_text)} title="Copiar">
                              <Copy className="h-4 w-4" />
                            </Button>
                            <Button variant="ghost" size="icon" onClick={() => downloadResult(result.output_text)} title="Baixar .txt">
                              <Download className="h-4 w-4" />
                            </Button>
                            <Button variant="ghost" size="icon" onClick={resetForm} title="Nova humanização">
                              <Loader2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      </div>

                      {viewMode === 'result' ? (
                        <div className="p-4 rounded-lg border bg-background max-h-[60vh] overflow-auto">
                          <pre className="whitespace-pre-wrap text-sm leading-relaxed">{result.output_text}</pre>
                        </div>
                      ) : (
                        <div className="p-4 rounded-lg border bg-background max-h-[60vh] overflow-auto">
                          {result.changes && result.changes.length > 0 ? (
                            <div className="space-y-3">
                              {result.changes.map((change, i: number) => (
                                <div key={i} className="p-3 rounded border space-y-2">
                                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                    <span className="px-2 py-0.5 rounded bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300">Original</span>
                                    <span className="px-2 py-0.5 rounded bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300">Humanizado</span>
                                    <span className="text-muted-foreground">— {change.reason}</span>
                                  </div>
                                  <div className="text-red-600 line-through">{change.original}</div>
                                  <div className="text-green-600 font-medium">{change.rewritten}</div>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div className="text-center py-8 text-muted-foreground">
                              <Info className="h-10 w-10 mx-auto mb-2 opacity-50" />
                              <p>Nenhuma alteração específica registrada para este texto.</p>
                              <p className="text-sm mt-1">O texto completo está na aba "Resultado".</p>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Stats */}
                      <div className="mt-4 grid gap-4 sm:grid-cols-3 text-sm">
                        <div className="p-3 rounded-lg bg-accent/50">
                          <p className="text-muted-foreground">Palavras processadas</p>
                          <p className="font-bold tabular-nums">{activeJobData?.words_processed?.toLocaleString('pt-BR')}</p>
                        </div>
                        <div className="p-3 rounded-lg bg-accent/50">
                          <p className="text-muted-foreground">Créditos cobrados</p>
                          <p className="font-bold tabular-nums">{activeJobData?.credits_charged}</p>
                        </div>
                        <div className="p-3 rounded-lg bg-accent/50">
                          <p className="text-muted-foreground">Modelo usado</p>
                          <p className="font-bold capitalize">{paid ? 'Sonnet 5 (pago)' : 'Haiku 4.5 (gratuito)'}</p>
                        </div>
                      </div>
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
              <Bot className="h-5 w-5" />
              Recentes
            </CardTitle>
          </CardHeader>
          <CardContent>
            {jobs?.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <Bot className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p className="text-sm">Nenhuma humanização ainda</p>
                <p className="text-xs mt-1">Sua primeira humanização aparecerá aqui</p>
              </div>
            ) : (
              <div className="space-y-2">
                {jobs?.slice(0, 10).map((job) => (
                  <NavLink key={job.id} to={`/humanize/${job.id}`} className="block">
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
                      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground mt-1">
                        <span className="capitalize">{job.params.tone || 'academico'}</span>
                        <span>•</span>
                        <span>{job.words_processed?.toLocaleString('pt-BR')} palavras</span>
                        <span>•</span>
                        <span>{job.credits_charged} créditos</span>
                        <span>•</span>
                        <span className="capitalize">{job.params.paid ? 'pago' : 'gratuito'}</span>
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

    {/* Direct Text Modal */}
    {isDirectTextModalOpen && (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 animate-in fade-in">
        <Card className="w-full max-w-2xl max-h-[80vh] flex flex-col">
          <CardHeader className="flex flex-row items-center justify-between border-b p-4">
            <CardTitle className="flex items-center gap-2">
              <Type className="h-5 w-5 text-primary" />
              Colar Texto Direto
            </CardTitle>
            <Button variant="ghost" size="icon" onClick={() => setIsDirectTextModalOpen(false)}>
              <X className="h-4 w-4" />
            </Button>
          </CardHeader>
          <CardContent className="flex-1 overflow-auto p-4">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <label className="block text-sm font-medium">Cole seu texto aqui</label>
                <span className="text-xs text-muted-foreground">
                  {modalWordCount.toLocaleString('pt-BR')} / {MAX_DIRECT_TEXT_WORDS.toLocaleString('pt-BR')} palavras
                  {modalWordCount < MIN_DIRECT_TEXT_WORDS && (
                    <span className="ml-2 text-orange-600">(mín. {MIN_DIRECT_TEXT_WORDS})</span>
                  )}
                </span>
              </div>
              <Textarea
                value={modalText}
                onChange={(e) => handleModalTextChange(e.target.value)}
                placeholder="Cole aqui o texto que deseja humanizar...&#10;&#10;Dica: funciona melhor com parágrafos completos. Mínimo 50 palavras, máximo 5.000 palavras."
                className="min-h-[300px] font-mono text-sm"
                rows={15}
              />
              <p className="text-xs text-muted-foreground">
                Mínimo {MIN_DIRECT_TEXT_WORDS} palavras para melhor resultado. Máximo {MAX_DIRECT_TEXT_WORDS.toLocaleString('pt-BR')} palavras.
                Texto muito curto pode não humanizar bem.
              </p>
            </div>
          </CardContent>
          <div className="border-t p-4 flex justify-end gap-2">
            <Button variant="outline" onClick={() => setIsDirectTextModalOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={confirmDirectText} disabled={modalWordCount < MIN_DIRECT_TEXT_WORDS || modalWordCount > MAX_DIRECT_TEXT_WORDS}>
              <Check className="h-4 w-4 mr-2" />
              Confirmar
            </Button>
          </div>
        </Card>
      </div>
    )}
    </>
  )
}