'use client'

import { useState, useCallback } from 'react'
import { useDocuments, useCreateSanitizeJob, useSanitizeJob, useSanitizeJobs } from '@/hooks/useApi'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/Tabs'
import { cn } from '@/lib/utils'
import {
  FileText,
  Loader2,
  CheckCircle,
  AlertCircle,
  Download,
  Shield,
  Eye,
  Copy,
  Type,
  AlertTriangle,
  Info,
  Sparkles,
} from 'lucide-react'
import { NavLink } from 'react-router-dom'
import type { SanitizeResult } from '@/types/api'
import { countWords } from '@/lib/utils'

// Type guards
function isSanitizeResult(result: unknown): result is SanitizeResult {
  return (
    typeof result === 'object' &&
    result !== null &&
    'text' in result &&
    'report' in result
  )
}

type InputMode = 'document' | 'text'

export function Sanitize() {
  const [inputMode, setInputMode] = useState<InputMode>('document')
  const [selectedDocId, setSelectedDocId] = useState<string>('')
  const [directText, setDirectText] = useState('')
  const [activeJobId, setActiveJobId] = useState<string | null>(null)
  const [showResult, setShowResult] = useState<string | null>(null)
  const [viewMode, setViewMode] = useState<'report' | 'preview'>('report')

  const { data: documents } = useDocuments(100, 0)
  const createMutation = useCreateSanitizeJob()
  const { data: jobs } = useSanitizeJobs(20, 0)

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
      setViewMode('report')
    } catch (error) {
      console.error('Erro ao criar job:', error)
    }
  }, [inputMode, selectedDocId, directText, createMutation])

  const { data: activeJob } = useSanitizeJob(activeJobId || '')

  const copyResult = (text: string) => {
    navigator.clipboard.writeText(text)
  }

  const downloadResult = (text: string, filename = 'sanitizado.txt') => {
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

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2">
            <Shield className="text-primary" />
            Sanitização
          </h1>
          <p className="text-muted-foreground">Remova metadados, caracteres invisíveis e vestígios de edição dos seus arquivos</p>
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
        <div className="p-4 rounded-lg border bg-green-50 border-green-200 dark:bg-green-900/20 dark:border-green-800">
          <div className="flex items-start gap-3">
            <Info className="h-5 w-5 text-green-600 dark:text-green-400 mt-0.5 shrink-0" />
            <div className="text-sm text-green-800 dark:text-green-200">
              <p className="font-medium">Bem-vindo à Sanitização!</p>
              <p className="mt-1">Selecione um documento ou cole o texto diretamente. A sanitização é <strong>gratuita</strong> (não consome créditos). Remove caracteres invisíveis, normaliza tipografia e limpa metadados do arquivo.</p>
            </div>
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Input Form */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Nova Sanitização</CardTitle>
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
                            {doc.filename} ({doc.mime_type.split('/')[1]?.toUpperCase()})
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
                      placeholder="Cole aqui o texto que deseja sanitizar...&#10;&#10;Funciona com qualquer tamanho de texto."
                      className="min-h-[200px] w-full font-mono text-sm rounded-md border border-input bg-background px-3 py-2 focus:outline-none focus:ring-2 focus:ring-ring focus:border-transparent"
                      rows={10}
                    />
                    <p className="text-xs text-muted-foreground mt-1">
                      A sanitização de texto remove caracteres invisíveis e normaliza tipografia (aspas, travessões, reticências).
                    </p>
                  </div>
                </TabsContent>
              </Tabs>

              {/* Info Box */}
              <div className="p-4 rounded-lg border bg-green-50 dark:bg-green-900/20">
                <div className="flex items-start gap-3">
                  <Shield className="h-5 w-5 text-green-600 dark:text-green-400 mt-0.5 shrink-0" />
                  <div className="text-sm text-green-800 dark:text-green-200">
                    <p className="font-medium mb-1">O que é removido</p>
                    <ul className="list-disc list-inside space-y-1">
                      <li>Caracteres invisíveis (zero-width, BOM, etc.)</li>
                      <li>Tipografia especial (aspas curvas, travessões, reticências)</li>
                      {inputMode === 'document' && (
                        <>
                          <li>Metadados do arquivo (autor, datas, revisões, comentários)</li>
                          <li>Propriedades do documento (core.xml, app.xml no DOCX)</li>
                          <li>Informações do PDF (/Info, XMP)</li>
                        </>
                      )}
                    </ul>
                    <p className="mt-2 font-medium">
                      <AlertTriangle className="h-4 w-4 inline mr-1" />
                      <strong>Grátis:</strong> A sanitização não consome créditos.
                    </p>
                  </div>
                </div>
              </div>

              {/* Submit */}
              <Button type="submit" disabled={createMutation.isPending || !canSubmit} className="w-full" size="lg">
                {createMutation.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Sanitizando...
                  </>
                ) : (
                  <>
                    <Shield className="h-4 w-4 mr-2" />
                    Sanitizar Arquivo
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
                      {activeJob.status === 'running' ? 'Sanitizando arquivo...' :
                       activeJob.status === 'done' ? 'Concluído!' : 'Falhou'}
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
                      <span>Falha na sanitização. Tente novamente ou entre em contato se persistir.</span>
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
            {showResult && activeJob?.result && isSanitizeResult(activeJob.result) && (
              <div className="mt-6 animate-in fade-in">
                {(() => {
                  const result = activeJob.result
                  return (
                    <>
                      <div className="flex items-center justify-between mb-4">
                        <h3 className="font-medium flex items-center gap-2">
                          <Sparkles className="h-5 w-5 text-green-600" />
                          Relatório de Sanitização
                        </h3>
                        <div className="flex items-center gap-2">
                          <Tabs value={viewMode} onValueChange={(v) => setViewMode(v as 'report' | 'preview')} className="hidden sm:flex">
                            <TabsList>
                              <TabsTrigger value="report">
                                <Shield className="h-3.5 w-3.5 mr-1.5" />
                                Relatório
                              </TabsTrigger>
                              <TabsTrigger value="preview">
                                <Eye className="h-3.5 w-3.5 mr-1.5" />
                                Prévia do Texto
                              </TabsTrigger>
                            </TabsList>
                          </Tabs>
                          <div className="flex gap-1">
                            <Button variant="ghost" size="icon" onClick={() => copyResult(result.text)} title="Copiar texto sanitizado">
                              <Copy className="h-4 w-4" />
                            </Button>
                            <Button variant="ghost" size="icon" onClick={() => downloadResult(result.text)} title="Baixar .txt">
                              <Download className="h-4 w-4" />
                            </Button>
                            <Button variant="ghost" size="icon" onClick={resetForm} title="Nova sanitização">
                              <Loader2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      </div>

                      {viewMode === 'report' && (
                        <Card>
                          <CardContent className="p-6">
                            <div className="grid gap-4 md:grid-cols-3">
                              <div className="text-center p-4 rounded-lg bg-green-50 dark:bg-green-900/20">
                                <div className="text-3xl font-bold text-green-600 dark:text-green-400">
                                  {result.report.invisible_chars_removed || 0}
                                </div>
                                <p className="text-sm text-muted-foreground">Invisíveis Removidos</p>
                              </div>
                              <div className="text-center p-4 rounded-lg bg-blue-50 dark:bg-blue-900/20">
                                <div className="text-3xl font-bold text-blue-600 dark:text-blue-400">
                                  {result.report.typography_normalized || 0}
                                </div>
                                <p className="text-sm text-muted-foreground">Tipografia Normalizada</p>
                              </div>
                              <div className="text-center p-4 rounded-lg bg-purple-50 dark:bg-purple-900/20">
                                <div className="text-3xl font-bold text-purple-600 dark:text-purple-400">
                                  {result.report.metadata_removed?.length || 0}
                                </div>
                                <p className="text-sm text-muted-foreground">Metadados Removidos</p>
                              </div>
                            </div>

                            {result.report.metadata_removed && result.report.metadata_removed.length > 0 && (
                              <div className="mt-4">
                                <h4 className="font-medium mb-2">Metadados removidos:</h4>
                                <div className="flex flex-wrap gap-2">
                                  {result.report.metadata_removed.map((m: string, i: number) => (
                                    <Badge key={i} variant="outline">{m}</Badge>
                                  ))}
                                </div>
                              </div>
                            )}

                            {result.report.metadata_removed && result.report.metadata_removed.length === 0 && (
                              <div className="mt-4 p-3 rounded-lg bg-green-50 border border-green-100 dark:bg-green-900/20 dark:border-green-800">
                                <div className="flex items-center gap-2">
                                  <CheckCircle className="h-4 w-4 text-green-600" />
                                  <span className="text-sm font-medium text-green-800 dark:text-green-300">
                                    Nenhum metadado encontrado no arquivo original.
                                  </span>
                                </div>
                              </div>
                            )}

                            <div className="mt-4 p-3 rounded-lg bg-accent/50 text-sm text-muted-foreground">
                              <Shield className="h-4 w-4 inline mr-1" />
                              <strong>Arquivo original preservado.</strong> O arquivo enviado não foi modificado — o texto sanitizado está disponível para download/cópia acima.
                            </div>
                          </CardContent>
                        </Card>
                      )}

                      {viewMode === 'preview' && (
                        <Card>
                          <CardHeader className="flex flex-row items-center justify-between">
                            <CardTitle className="flex items-center gap-2">
                              <Eye className="h-5 w-5 text-primary" />
                              Texto Sanitizado (Prévia)
                            </CardTitle>
                          </CardHeader>
                          <CardContent>
                            <div className="p-4 rounded-lg border bg-background max-h-[60vh] overflow-auto">
                              <pre className="whitespace-pre-wrap text-sm leading-relaxed">{result.text.slice(0, 10000)}{result.text.length > 10000 ? '... (truncado)' : ''}</pre>
                            </div>
                            <p className="text-xs text-muted-foreground mt-2 text-center">
                              {result.text.length.toLocaleString('pt-BR')} caracteres total
                            </p>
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
              <Shield className="h-5 w-5" />
              Recentes
            </CardTitle>
          </CardHeader>
          <CardContent>
            {jobs?.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <Shield className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p className="text-sm">Nenhuma sanitização ainda</p>
                <p className="text-xs mt-1">Sua primeira sanitização aparecerá aqui</p>
              </div>
            ) : (
              <div className="space-y-2">
                {jobs?.slice(0, 10).map((job) => (
                  <NavLink key={job.id} to={`/sanitize/${job.id}`} className="block">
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
                      {job.result && isSanitizeResult(job.result) && (
                        <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
                          <span>{job.result.report.invisible_chars_removed || 0} invisíveis</span>
                          <span>•</span>
                          <span>{job.result.report.typography_normalized || 0} tipografia</span>
                          <span>•</span>
                          <span>{job.result.report.metadata_removed?.length || 0} metadados</span>
                        </div>
                      )}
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