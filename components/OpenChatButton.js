'use client';

export default function OpenChatButton({ className, children, onOpen }) {
  return (
    <button
      type="button"
      className={className}
      onClick={() => { onOpen?.(); window.dispatchEvent(new Event('bardasht:open-chat')); }}
    >
      {children}
    </button>
  );
}
