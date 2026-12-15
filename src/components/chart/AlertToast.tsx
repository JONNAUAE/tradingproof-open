'use client';
import React from 'react';
import type { AlertToast } from '@/hooks/useAlertNotifications';
import { cssVars, radius } from '@/lib/designTokens';
import { Bell, X } from 'lucide-react';
interface AlertToastContainerProps {
    toasts: AlertToast[];
    onDismiss: (id: string) => void;
}
export const AlertToastContainer: React.FC<AlertToastContainerProps> = ({ toasts, onDismiss, }) => {
    if (toasts.length === 0)
        return null;
    return (<div style={{
            position: 'absolute',
            bottom: 36,
            right: 8,
            zIndex: 500,
            display: 'flex',
            flexDirection: 'column-reverse',
            gap: 8,
            pointerEvents: 'none',
        }}>
      {toasts.map((toast) => (<div key={toast.id} style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                background: cssVars.surface,
                border: `1px solid ${toast.color}66`,
                borderRadius: radius.md,
                padding: '10px 14px',
                minWidth: 260,
                maxWidth: 340,
                boxShadow: '0 4px 16px rgba(0,0,0,0.5)',
                pointerEvents: 'all',
                animation: 'slideInRight 0.2s ease',
            }}>
          
          <Bell size={15} color={toast.color} style={{ flexShrink: 0 }}/>

          
          <span style={{
                color: cssVars.text,
                fontSize: 11,
                fontFamily: 'monospace',
                flex: 1,
                lineHeight: 1.4,
            }}>
            {toast.message}
          </span>

          
          <button onClick={() => onDismiss(toast.id)} style={{
                background: 'transparent',
                border: 'none',
                color: cssVars.textMuted,
                cursor: 'pointer',
                padding: 0,
                flexShrink: 0,
                display: 'flex',
                alignItems: 'center',
            }}>
            <X size={13}/>
          </button>
        </div>))}
      <style>{`
        @keyframes slideInRight {
          from { opacity: 0; transform: translateX(20px); }
          to   { opacity: 1; transform: translateX(0); }
        }
      `}</style>
    </div>);
};
