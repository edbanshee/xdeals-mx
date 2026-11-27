import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let friendly =
      'Ocurrió un problema inesperado al cargar tus datos. Puedes recargar la página para continuar.';

    if (error.message.startsWith('{')) {
      try {
        const parsed = JSON.parse(error.message) as { error?: string };
        if (parsed.error?.includes('Quota exceeded')) {
          friendly =
            'Se alcanzó temporalmente el límite diario de lecturas en Firestore. Se restablecerá automáticamente mañana.';
        } else if (parsed.error?.includes('permission')) {
          friendly =
            'No tienes permisos para completar esta operación. Verifica que hayas iniciado sesión con tu cuenta de Google.';
        }
      } catch {
        // usar mensaje amigable por defecto
      }
    }

    return { hasError: true, message: friendly };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[XPlay Anywhere Deals] ErrorBoundary:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#121417] px-4 text-[#F2F4F7]">
          <div className="w-full max-w-md rounded-2xl border border-[#2B303B] bg-[#1A1D22] p-6 text-center">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-[#2E2023] text-[#DF8E92]">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </div>
            <h1 className="mt-4 font-display text-lg font-bold text-[#F2F4F7]">
              Algo salió mal
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#A3AAB5]">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 inline-flex h-10 items-center gap-2 rounded-lg bg-[#107C10] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#158A15] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#78C894]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Recargar aplicación</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
