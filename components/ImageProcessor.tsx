import React, { forwardRef, useImperativeHandle, useRef } from 'react';
import { View } from 'react-native';
import { WebView, WebViewMessageEvent } from 'react-native-webview';

export interface ImageProcessorHandle {
  processImage: (base64: string, timestamp: string) => Promise<string>;
  isReady: () => boolean;
}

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

const ImageProcessor = forwardRef<ImageProcessorHandle>((_, ref) => {
  const webViewRef = useRef<WebView>(null);
  const resolveRef = useRef<((data: string) => void) | null>(null);
  const rejectRef = useRef<((err: Error) => void) | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const readyRef = useRef(false);

  useImperativeHandle(ref, () => ({
    isReady: () => readyRef.current,
    processImage: (base64: string, timestamp: string): Promise<string> => {
      return new Promise((resolve, reject) => {
        if (resolveRef.current) {
          rejectRef.current?.(new Error('Processor busy'));
        }
        resolveRef.current = resolve;
        rejectRef.current = reject;

        if (timeoutRef.current) clearTimeout(timeoutRef.current);
        timeoutRef.current = setTimeout(() => {
          if (resolveRef.current) {
            resolveRef.current = null;
            rejectRef.current = null;
            reject(new Error('Processing timeout'));
          }
        }, 45000);

        const safe = JSON.stringify(timestamp);
        const code = `window.__processImage(${JSON.stringify(base64)},${safe});true;`;
        webViewRef.current?.injectJavaScript(code);
      });
    },
  }));

  const handleMessage = (event: WebViewMessageEvent) => {
    try {
      const msg = JSON.parse(event.nativeEvent.data) as {
        type: string; data?: string; message?: string;
      };
      if (msg.type === 'ready') {
        readyRef.current = true;
        return;
      }
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      const res = resolveRef.current;
      const rej = rejectRef.current;
      resolveRef.current = null;
      rejectRef.current = null;
      if (msg.type === 'result' && msg.data && res) {
        res(msg.data);
      } else if (msg.type === 'error' && rej) {
        rej(new Error(msg.message ?? 'Unknown error'));
      }
    } catch {
      // ignore parse errors
    }
  };

  return (
    <View style={{ width: 1, height: 1, opacity: 0, overflow: 'hidden' }}>
      <WebView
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

ImageProcessor.displayName = 'ImageProcessor';
export default ImageProcessor;
