'use client';
import { Component, type ReactNode, type ErrorInfo } from 'react';
import { reportErrorToSentry } from '@/lib/sentry/report';
import { clientLocale, errorScreenTexts } from '@/i18n/errorScreens';
interface Props {
    children: ReactNode;
    onReset?: () => void;
    onError?: (error: Error, info: ErrorInfo) => void;
    fill?: boolean;
    fallback?: ReactNode;
}
interface State {
    hasError: boolean;
    error: Error | null;
    showOverlay: boolean;
    resetKey: number;
}
export class ChartErrorBoundary extends Component<Props, State> {
    constructor(props: Props) {
        super(props);
        this.state = {
            hasError: false,
            error: null,
            showOverlay: false,
            resetKey: 0,
        };
    }
    static getDerivedStateFromError(error: Error): Partial<State> {
        return { hasError: true, error, showOverlay: true };
    }
    componentDidCatch(error: Error, info: ErrorInfo) {
        console.error('[TradingProof] Chart render error:', error, info.componentStack);
        reportErrorToSentry(error, { boundary: 'chart', componentStack: (info.componentStack ?? '').slice(0, 2000) });
        this.props.onError?.(error, info);
    }
    dismiss = () => this.setState({ showOverlay: false });
    reset = () => {
        this.setState(s => ({
            hasError: false,
            error: null,
            showOverlay: false,
            resetKey: s.resetKey + 1,
        }));
        this.props.onReset?.();
    };
    render() {
        const { children } = this.props;
        const { hasError, error, showOverlay, resetKey } = this.state;
        const fillStyle = this.props.fill
            ? { position: 'relative' as const, width: '100%', height: '100%' }
            : { position: 'relative' as const };
        const innerStyle = this.props.fill
            ? { width: '100%', height: '100%' }
            : {};
        const tx = showOverlay ? errorScreenTexts(clientLocale()).chartBoundary : null;
        return (<div style={fillStyle}>
        
        <div key={resetKey} style={innerStyle}>
          {hasError ? (this.props.fallback ?? null) : children}
        </div>

        {showOverlay && tx && (<div style={{
                    position: 'absolute',
                    top: 12,
                    left: 12,
                    right: 12,
                    zIndex: 9999,
                    padding: '12px 16px',
                    background: 'color-mix(in srgb, var(--nx-accent-red) 92%, transparent)',
                    border: '1px solid var(--nx-accent-red)',
                    borderRadius: 8,
                    color: '#fff',
                    fontFamily: 'inherit',
                    fontSize: 12,
                    boxShadow: '0 8px 24px rgba(0,0,0,0.5)',
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 12,
                    pointerEvents: 'auto',
                }}>
            <span style={{ fontSize: 18, lineHeight: 1, flexShrink: 0 }}>⚠</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 700, marginBottom: 4 }}>
                {tx.title}
              </div>
              <div style={{
                    opacity: 0.9,
                    fontFamily: 'monospace',
                    fontSize: 11,
                    wordBreak: 'break-word',
                    maxHeight: 60,
                    overflow: 'hidden',
                }}>
                {error?.message ?? tx.unknown}
              </div>
              <div style={{ marginTop: 8, opacity: 0.85, fontSize: 11 }}>
                {tx.hint}
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flexShrink: 0 }}>
              <button onClick={this.reset} style={{
                    padding: '5px 12px',
                    background: '#fff',
                    color: 'var(--nx-accent-red)',
                    border: 'none',
                    borderRadius: 4,
                    cursor: 'pointer',
                    fontWeight: 600,
                    fontSize: 11,
                    fontFamily: 'inherit',
                }}>
                {tx.reset}
              </button>
              <button onClick={this.dismiss} style={{
                    padding: '5px 12px',
                    background: 'transparent',
                    color: '#fff',
                    border: '1px solid rgba(255,255,255,0.5)',
                    borderRadius: 4,
                    cursor: 'pointer',
                    fontSize: 11,
                    fontFamily: 'inherit',
                }}>
                {tx.dismiss}
              </button>
            </div>
          </div>)}
      </div>);
    }
}
