import React, { forwardRef, useImperativeHandle, useRef } from 'react';
import { View, Platform } from 'react-native';

export interface ImageProcessorHandle {
  processImage: (base64: string, timestamp: string) => Promise<string>;
  isReady: () => boolean;
}

// ─── Web implementation using direct Canvas API ───────────────────────────────
function useWebProcessor(ref: React.ForwardedRef<ImageProcessorHandle>) {
  const readyRef = useRef(true); // Web is always ready (no WebView to load)

  useImperativeHandle(ref, () => ({
    isReady: () => readyRef.current,
    processImage: (base64: string, timestamp: string): Promise<string> => {
      return new Promise((resolve, reject) => {
        try {
          if (!base64 || !base64.length) {
            reject(new Error('Empty image data'));
            return;
          }
          const img = new window.Image();
          img.onload = () => {
            try {
              const W = img.naturalWidth || img.width;
              const H = img.naturalHeight || img.height;
              if (!W || !H) {
                reject(new Error('Invalid image dimensions'));
                return;
              }

              const canvas = document.createElement('canvas');
              canvas.width = W;
              canvas.height = H;
              const ctx = canvas.getContext('2d');
              if (!ctx) {
                reject(new Error('Could not get canvas context'));
                return;
              }

              ctx.clearRect(0, 0, W, H);
              ctx.drawImage(img, 0, 0, W, H);

              // Dynamic font size based on resolution
              const fontSize = Math.max(18, Math.min(100, Math.round(H / 38)));
              const margin = Math.max(20, Math.round(fontSize * 0.55));
              ctx.font = `bold ${fontSize}px Arial, Helvetica, sans-serif`;
              ctx.textAlign = 'right';
              ctx.textBaseline = 'bottom';

              const textWidth = ctx.measureText(timestamp).width;
              const bgPadH = Math.round(fontSize * 0.45);
              const bgPadV = Math.round(fontSize * 0.3);

              // Semi-transparent dark pill behind text
              ctx.fillStyle = 'rgba(0,0,0,0.52)';
              const rx = W - margin - textWidth - bgPadH;
              const ry = H - margin - fontSize - bgPadV;
              const rw = textWidth + bgPadH * 2;
              const rh = fontSize + bgPadV * 2;
              const rad = Math.round(fontSize * 0.18);
              ctx.beginPath();
              ctx.moveTo(rx + rad, ry);
              ctx.lineTo(rx + rw - rad, ry);
              ctx.quadraticCurveTo(rx + rw, ry, rx + rw, ry + rad);
              ctx.lineTo(rx + rw, ry + rh - rad);
              ctx.quadraticCurveTo(rx + rw, ry + rh, rx + rw - rad, ry + rh);
              ctx.lineTo(rx + rad, ry + rh);
              ctx.quadraticCurveTo(rx, ry + rh, rx, ry + rh - rad);
              ctx.lineTo(rx, ry + rad);
              ctx.quadraticCurveTo(rx, ry, rx + rad, ry);
              ctx.closePath();
              ctx.fill();

              // White text with shadow
              ctx.shadowColor = 'rgba(0,0,0,0.85)';
              ctx.shadowBlur = Math.round(fontSize * 0.1);
              ctx.shadowOffsetX = Math.round(fontSize * 0.04);
              ctx.shadowOffsetY = Math.round(fontSize * 0.04);
              ctx.fillStyle = '#FFFFFF';
              ctx.fillText(timestamp, W - margin, H - margin);

              const result = canvas.toDataURL('image/jpeg', 0.93);
              resolve(result);
            } catch (e) {
              reject(new Error(String(e)));
            }
          };
          img.onerror = () => {
            reject(new Error('Image load failed'));
          };
          img.src = 'data:image/jpeg;base64,' + base64;
        } catch (e) {
          reject(new Error(String(e)));
        }
      });
    },
  }));

  return null; // No DOM element needed on web
}

// ─── Native implementation using WebView ──────────────────────────────────────
const PROCESSOR_HTML = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#000;overflow:hidden">
<canvas id="c" style="position:absolute;top:-9999px;left:-9999px"></canvas>
<script>
window.__processImage = function(base64, timestamp) {
  try {
    var img = new Image();
    img.onload = function() {
      var W = img.naturalWidth || img.width;
      var H = img.naturalHeight || img.height;
      if (!W || !H) {
        window.ReactNativeWebView.postMessage(JSON.stringify({type:'error',message:'Invalid dimensions'}));
        return;
      }
      var canvas = document.getElementById('c');
      canvas.width = W;
      canvas.height = H;
      var ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, W, H);
      ctx.drawImage(img, 0, 0, W, H);

      // Dynamic font size based on resolution
      var fontSize = Math.max(18, Math.min(100, Math.round(H / 38)));
      var margin = Math.max(20, Math.round(fontSize * 0.55));
      var fontStr = 'bold ' + fontSize + 'px Arial, Helvetica, sans-serif';
      ctx.font = fontStr;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';

      var textWidth = ctx.measureText(timestamp).width;
      var bgPadH = Math.round(fontSize * 0.45);
      var bgPadV = Math.round(fontSize * 0.3);

      // Semi-transparent dark pill behind text
      ctx.fillStyle = 'rgba(0,0,0,0.52)';
      var rx = W - margin - textWidth - bgPadH;
      var ry = H - margin - fontSize - bgPadV;
      var rw = textWidth + bgPadH * 2;
      var rh = fontSize + bgPadV * 2;
      var rad = Math.round(fontSize * 0.18);
      ctx.beginPath();
      ctx.moveTo(rx + rad, ry);
      ctx.lineTo(rx + rw - rad, ry);
      ctx.quadraticCurveTo(rx + rw, ry, rx + rw, ry + rad);
      ctx.lineTo(rx + rw, ry + rh - rad);
      ctx.quadraticCurveTo(rx + rw, ry + rh, rx + rw - rad, ry + rh);
      ctx.lineTo(rx + rad, ry + rh);
      ctx.quadraticCurveTo(rx, ry + rh, rx, ry + rh - rad);
      ctx.lineTo(rx, ry + rad);
      ctx.quadraticCurveTo(rx, ry, rx + rad, ry);
      ctx.closePath();
      ctx.fill();

      // White text with shadow
      ctx.shadowColor = 'rgba(0,0,0,0.85)';
      ctx.shadowBlur = Math.round(fontSize * 0.1);
      ctx.shadowOffsetX = Math.round(fontSize * 0.04);
      ctx.shadowOffsetY = Math.round(fontSize * 0.04);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(timestamp, W - margin, H - margin);

      var result = canvas.toDataURL('image/jpeg', 0.93);
      canvas.width = 1; canvas.height = 1;
      window.ReactNativeWebView.postMessage(JSON.stringify({type:'result',data:result}));
    };
    img.onerror = function() {
      window.ReactNativeWebView.postMessage(JSON.stringify({type:'error',message:'Image load failed'}));
    };
    img.src = 'data:image/jpeg;base64,' + base64;
  } catch(e) {
    window.ReactNativeWebView.postMessage(JSON.stringify({type:'error',message:String(e)}));
  }
};
window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify({type:'ready'}));
</script>
</body></html>`;

// Conditionally require WebView only on native platforms
let WebViewComponent: React.ComponentType<any> | null = null;
if (Platform.OS !== 'web') {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const webviewModule = require('react-native-webview');
    WebViewComponent = webviewModule.WebView || webviewModule.default;
  } catch {
    // WebView not available
  }
}

const NativeImageProcessor = forwardRef<ImageProcessorHandle>((_, ref) => {
  const webViewRef = useRef<any>(null);
  const resolveRef = useRef<((data: string) => void) | null>(null);
  const rejectRef = useRef<((err: Error) => void) | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const readyRef = useRef(false);

  useImperativeHandle(ref, () => ({
    isReady: () => readyRef.current,
    processImage: (base64: string, timestamp: string): Promise<string> => {
      return new Promise((resolve, reject) => {
        try {
          // Reject any previously pending promise to avoid stale references
          if (resolveRef.current) {
            const prevReject = rejectRef.current;
            resolveRef.current = null;
            rejectRef.current = null;
            try { prevReject?.(new Error('Processor busy')); } catch { /* ignore */ }
          }

          if (!webViewRef.current) {
            reject(new Error('WebView not available'));
            return;
          }

          resolveRef.current = resolve;
          rejectRef.current = reject;

          if (timeoutRef.current) clearTimeout(timeoutRef.current);
          // Capture the resolve reference at scheduling time to guard stale rejections
          const capturedResolve = resolve;
          timeoutRef.current = setTimeout(() => {
            if (resolveRef.current === capturedResolve) {
              resolveRef.current = null;
              rejectRef.current = null;
              reject(new Error('Processing timeout'));
            }
          }, 45000);

          const safe = JSON.stringify(timestamp);
          // Wrap the injected call in try/catch so JS errors post back as error messages
          const code = `try{window.__processImage(${JSON.stringify(base64)},${safe});}catch(e){window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(JSON.stringify({type:'error',message:String(e)}));}true;`;
          try {
            webViewRef.current.injectJavaScript(code);
          } catch (injectErr) {
            if (timeoutRef.current) clearTimeout(timeoutRef.current);
            resolveRef.current = null;
            rejectRef.current = null;
            reject(new Error('Failed to inject JavaScript: ' + String(injectErr)));
          }
        } catch (e) {
          reject(new Error(String(e)));
        }
      });
    },
  }));

  const handleMessage = (event: { nativeEvent: { data: string } }) => {
    try {
      const msg = JSON.parse(event.nativeEvent.data) as {
        type: string; data?: string; message?: string;
      };
      if (msg.type === 'ready') {
        readyRef.current = true;
        return;
      }
      // Clear timeout before settling the promise
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
      const res = resolveRef.current;
      const rej = rejectRef.current;
      resolveRef.current = null;
      rejectRef.current = null;
      // Only settle if there is an active handler (guards against stale/duplicate messages)
      if (msg.type === 'result' && msg.data && res) {
        try { res(msg.data); } catch { /* ignore resolver errors */ }
      } else if (msg.type === 'error' && rej) {
        try { rej(new Error(msg.message ?? 'Unknown error')); } catch { /* ignore rejecter errors */ }
      }
    } catch {
      // ignore parse errors from unrelated WebView messages
    }
  };

  if (!WebViewComponent) {
    // Fallback: mark as not ready if WebView is unavailable on native
    return null;
  }

  const WV = WebViewComponent;

  return (
    <View style={{ width: 1, height: 1, opacity: 0, overflow: 'hidden' }}>
      <WV
        ref={webViewRef}
        source={{ html: PROCESSOR_HTML }}
        onMessage={handleMessage}
        javaScriptEnabled
        domStorageEnabled
        allowFileAccess
        style={{ width: 1, height: 1 }}
        onLoadEnd={() => {
          readyRef.current = true;
        }}
      />
    </View>
  );
});

NativeImageProcessor.displayName = 'NativeImageProcessor';

// ─── Web wrapper component ────────────────────────────────────────────────────
const WebImageProcessor = forwardRef<ImageProcessorHandle>((_, ref) => {
  useWebProcessor(ref);
  return null;
});

WebImageProcessor.displayName = 'WebImageProcessor';

// ─── Platform-aware export ────────────────────────────────────────────────────
const ImageProcessor = forwardRef<ImageProcessorHandle>((props, ref) => {
  if (Platform.OS === 'web') {
    return <WebImageProcessor ref={ref} />;
  }
  return <NativeImageProcessor ref={ref} />;
});

ImageProcessor.displayName = 'ImageProcessor';
export default ImageProcessor;
