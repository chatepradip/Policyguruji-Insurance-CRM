import React from 'react';
import { CheckCheck } from 'lucide-react';

interface WhatsAppPreviewBubbleProps {
  text: string;
}

/**
 * Safely parses WhatsApp inline markdown (*bold* and _italic_) into React elements
 * without any raw HTML injection.
 */
function renderWhatsAppInline(line: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const regex = /(\*[^*\n]+\*|_[^_\n]+_|https?:\/\/[^\s]+)/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = regex.exec(line)) !== null) {
    if (match.index > lastIdx) {
      nodes.push(line.slice(lastIdx, match.index));
    }
    const token = match[0];
    if (token.startsWith('*') && token.endsWith('*') && token.length > 2) {
      nodes.push(
        <strong key={`b_${keyIdx++}`} className="font-bold text-[#0A0F0D]">
          {token.slice(1, -1)}
        </strong>
      );
    } else if (token.startsWith('_') && token.endsWith('_') && token.length > 2) {
      nodes.push(
        <em key={`i_${keyIdx++}`} className="italic text-neutral-700">
          {token.slice(1, -1)}
        </em>
      );
    } else if (token.startsWith('http://') || token.startsWith('https://')) {
      nodes.push(
        <span key={`u_${keyIdx++}`} className="text-[#027EB5] underline break-all">
          {token}
        </span>
      );
    } else {
      nodes.push(token);
    }
    lastIdx = match.index + token.length;
  }

  if (lastIdx < line.length) {
    nodes.push(line.slice(lastIdx));
  }
  return nodes;
}

export const WhatsAppPreviewBubble: React.FC<WhatsAppPreviewBubbleProps> = ({ text }) => {
  const lines = text.split('\n');
  const nowLabel = new Date().toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });

  return (
    <div className="rounded-xl bg-[#EFEAE2] border border-[#DFD8CC] p-3.5 sm:p-4">
      <div className="max-w-[96%] ml-auto rounded-2xl rounded-tr-sm bg-[#D9FDD3] border border-[#C3F0BC] px-3.5 py-2.5 shadow-xs">
        <div className="text-[13px] text-[#111B21] leading-relaxed whitespace-pre-wrap break-words space-y-0.5">
          {lines.map((line, idx) =>
            line.trim() === '' ? (
              <div key={idx} className="h-2" />
            ) : (
              <div key={idx}>{renderWhatsAppInline(line)}</div>
            )
          )}
        </div>
        <div className="mt-1.5 flex items-center justify-end gap-1 text-[10px] text-[#54656F] tabular-nums">
          <span>{nowLabel}</span>
          <CheckCheck className="w-3.5 h-3.5 text-[#53BDEB]" />
        </div>
      </div>
    </div>
  );
};
