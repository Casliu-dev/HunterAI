'use client'

import { useState, useCallback, useRef } from 'react'
import { useDocuments, useUploadDocument, useDeleteDocument } from '@/hooks/useApi'
import { documentService } from '@/services/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Badge } from '@/components/ui/Badge'
import { Progress } from '@/components/ui/Progress'
import { cn } from '@/lib/utils'
import {
  FileText,
  Upload,
  Download,
  Trash2,
  Eye,
  Search,
  Loader2,
  X,
  Plus,
  CheckCircle,
  AlertCircle,
  Cloud,
} from 'lucide-react'
import { format } from 'date-fns'

const ACCEPTED_TYPES = ['.txt', '.docx', '.pdf', 'text/plain', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/pdf']

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function validateFile(file: File): string | null {
  if (!ACCEPTED_TYPES.some(t => file.type === t || file.name.endsWith(t))) {
    return 'Apenas arquivos .txt, .docx e .pdf são aceitos'
  }
  if (file.size > 10 * 1024 * 1024) {
    return 'Arquivo muito grande (máx. 10 MB)'
  }
  return null
}

export function Documents() {
  const [page, setPage] = useState(1)
  const limit = 10
  const [search, setSearch] = useState('')
  const [previewId, setPreviewId] = useState<string | null>(null)
  const [previewText, setPreviewText] = useState('')
  const [dragActive, setDragActive] = useState(false)
  const [uploadProgress, setUploadProgress] = useState<{ file: File; progress: number } | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const { data: documents, isLoading, isError, refetch } = useDocuments(limit, (page - 1) * limit)
  const uploadMutation = useUploadDocument()
  const deleteMutation = useDeleteDocument()

  const handleDrag = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true)
    } else if (e.type === 'dragleave') {
      setDragActive(false)
    }
  }, [])

  const handleDrop = useCallback(async (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setDragActive(false)

    const file = e.dataTransfer.files[0]
    if (file) {
      const error = validateFile(file)
      if (error) {
        alert(error)
        return
      }
      await uploadFile(file)
    }
  }, [])

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      const error = validateFile(file)
      if (error) {
        alert(error)
        if (e.target) e.target.value = ''
        return
      }
      await uploadFile(file)
      if (e.target) e.target.value = ''
    }
  }

  const uploadFile = async (file: File) => {
    setUploadProgress({ file, progress: 0 })
    try {
      // Simulate progress since we can't track real upload progress with current API
      const progressInterval = setInterval(() => {
        setUploadProgress(prev => prev && prev.progress < 90 ? { ...prev, progress: prev.progress + 10 } : prev)
      }, 100)

      await uploadMutation.mutateAsync(file)
      clearInterval(progressInterval)
      setUploadProgress({ file, progress: 100 })
      refetch()
      setTimeout(() => setUploadProgress(null), 1000)
    } catch (error) {
      setUploadProgress(null)
      console.error('Erro ao fazer upload:', error)
    }
  }

  const handlePreview = async (id: string) => {
    if (previewId === id) {
      setPreviewId(null)
      setPreviewText('')
      return
    }
    setPreviewId(id)
    const result = await documentService.getText(id)
    if (result?.text) {
      setPreviewText(result.text.slice(0, 3000) + (result.text.length > 3000 ? '...' : ''))
    }
  }

  const handleDownload = async (id: string, filename: string, mimeType: string) => {
    const response = await fetch(`/api/v1/documents/${id}/download`, {
      headers: {
        Authorization: `Bearer ${localStorage.getItem('access_token')}`,
      },
    })
    if (response.ok) {
      const blob = await response.blob()
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      document.body.appendChild(a)
      a.click()
      window.URL.revokeObjectURL(url)
      document.body.removeChild(a)
    }
  }

  const handleDelete = async (id: string) => {
    if (confirm('Tem certeza que deseja excluir este documento?')) {
      await deleteMutation.mutateAsync(id)
      refetch()
    }
  }

  const emptyState = (
    <div className="text-center py-16 text-muted-foreground">
      <div className={cn("mx-auto mb-6 p-4 rounded-full bg-accent/50", dragActive ? "bg-primary/10 border-2 border-primary" : "border-2 border-dashed")}>
        <Cloud className={cn("h-12 w-12 mx-auto", dragActive ? "text-primary" : "text-muted-foreground/50")} />
      </div>
      <p className="text-lg font-medium mb-2">
        {dragActive ? 'Solte o arquivo aqui' : 'Nenhum documento encontrado'}
      </p>
      <p className="text-sm mb-6 max-w-xs mx-auto">
        {dragActive ? 'Arraste um .txt, .docx ou .pdf' : 'Envie seu primeiro documento para começar a usar o HunterAI'}
      </p>
      <div className="flex flex-col sm:flex-row gap-3 justify-center items-center">
        <Button onClick={() => fileInputRef.current?.click()}>
          <Upload className="h-4 w-4 mr-2" />
          Selecionar Arquivo
        </Button>
        <input
          ref={fileInputRef}
          type="file"
          accept={ACCEPTED_TYPES.join(',')}
          onChange={handleFileSelect}
          className="hidden"
        />
      </div>
    </div>
  )

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Documentos</h1>
          <p className="text-muted-foreground">Gerencie seus arquivos enviados</p>
        </div>
        <Button onClick={() => fileInputRef.current?.click()}>
          <Plus className="h-4 w-4 mr-2" />
          Novo Documento
        </Button>
      </div>

      {/* Drop Zone / Upload Area */}
      <Card
        className={cn(
          "border-2 transition-all duration-200",
          dragActive ? "border-primary bg-primary/5" : "border-dashed hover:border-primary/50"
        )}
        onDragEnter={handleDrag}
        onDragLeave={handleDrag}
        onDragOver={handleDrag}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept={ACCEPTED_TYPES.join(',')}
          onChange={handleFileSelect}
          className="hidden"
        />
        <CardContent className="py-12">
          {uploadProgress ? (
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center">
                  <FileText className="h-5 w-5 text-primary" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium truncate">{uploadProgress.file.name}</p>
                  <p className="text-sm text-muted-foreground">{formatFileSize(uploadProgress.file.size)}</p>
                </div>
                {uploadProgress.progress === 100 ? (
                  <CheckCircle className="h-5 w-5 text-green-600" />
                ) : (
                  <Loader2 className="h-5 w-5 animate-spin text-primary" />
                )}
              </div>
              <Progress value={uploadProgress.progress} className="h-2" />
              <p className="text-sm text-muted-foreground text-center">
                {uploadProgress.progress === 100 ? 'Upload concluído!' : 'Enviando e processando...'}
              </p>
            </div>
          ) : documents?.items.length === 0 ? (
            emptyState
          ) : (
            <div className="text-center py-4">
              <Cloud className="h-10 w-10 mx-auto text-muted-foreground/30 mb-3" />
              <p className="text-sm text-muted-foreground">
                {documents?.items.length ?? 0} documento{(documents?.items.length ?? 0) !== 1 ? 's' : ''} • Arraste outro arquivo ou clique para enviar
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Documents Table */}
      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <CardTitle>Lista de Documentos</CardTitle>
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Buscar documentos..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-10"
              />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
          ) : isError ? (
            <div className="text-center py-12 text-red-600 flex flex-col items-center gap-2">
              <AlertCircle className="h-8 w-8" />
              <p>Erro ao carregar documentos</p>
              <Button variant="outline" size="sm" onClick={() => refetch()}>
                Tentar novamente
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="hidden md:grid grid-cols-[1fr_100px_120px_140px_100px] gap-4 px-3 py-2 text-sm font-medium text-muted-foreground border-b">
                <span>Nome</span>
                <span>Tipo</span>
                <span>Tamanho</span>
                <span>Data</span>
                <span>Ações</span>
              </div>
              {documents?.items.map((doc) => (
                <div key={doc.id} className="flex items-center gap-4 p-3 border-b hover:bg-accent/50 transition-colors">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="h-10 w-10 rounded-lg bg-accent/50 flex items-center justify-center shrink-0">
                      <FileText className="h-5 w-5 text-muted-foreground" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-medium truncate">{doc.filename}</p>
                      <p className="text-xs text-muted-foreground truncate">
                        {doc.word_count.toLocaleString('pt-BR')} palavras • {doc.mime_type.split('/')[1]?.toUpperCase()}
                      </p>
                    </div>
                  </div>
                  <div className="hidden md:block w-24 text-sm text-muted-foreground">
                    <Badge variant="outline" className="h-5 px-2">{doc.mime_type.split('/')[1]?.toUpperCase()}</Badge>
                  </div>
                  <div className="hidden md:block w-28 text-sm text-muted-foreground">
                    {formatFileSize(doc.size_bytes)}
                  </div>
                  <div className="hidden md:block w-36 text-sm text-muted-foreground">
                    {format(new Date(doc.created_at), 'dd/MM/yyyy HH:mm')}
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handlePreview(doc.id)}
                      aria-label={previewId === doc.id ? 'Fechar prévia' : 'Ver prévia'}
                    >
                      <Eye className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleDownload(doc.id, doc.filename, doc.mime_type)}
                      aria-label="Download"
                    >
                      <Download className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleDelete(doc.id)}
                      aria-label="Excluir"
                      className="text-red-600 hover:text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Pagination */}
          {documents && documents.total > limit && (
            <div className="flex items-center justify-between mt-4 pt-4 border-t">
              <p className="text-sm text-muted-foreground">
                Mostrando {(page - 1) * limit + 1} a {Math.min(page * limit, documents.total)} de {documents.total}
              </p>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage(p => Math.max(1, p - 1))}
                  disabled={page === 1}
                >
                  Anterior
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage(p => Math.min(p + 1, Math.ceil(documents.total / limit)))}
                  disabled={page * limit >= documents.total}
                >
                  Próxima
                </Button>
              </div>
            </div>
          )}

          {/* Preview Modal */}
          {previewId && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
              <Card className="w-full max-w-3xl max-h-[80vh] flex flex-col">
                <CardHeader className="flex flex-row items-center justify-between border-b p-4">
                  <CardTitle>Prévia do Documento</CardTitle>
                  <Button variant="ghost" size="icon" onClick={() => setPreviewId(null)}>
                    <X className="h-4 w-4" />
                  </Button>
                </CardHeader>
                <CardContent className="flex-1 overflow-auto p-4">
                  <pre className="whitespace-pre-wrap text-sm font-mono">{previewText}</pre>
                </CardContent>
              </Card>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}