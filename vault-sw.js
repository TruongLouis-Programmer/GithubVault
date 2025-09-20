// Service Worker for Video Streaming with Range Support
// Handles encrypted video streaming with range requests for seeking/scrubbing

const CACHE_NAME = 'vault-video-cache-v1';
const enc = new TextEncoder();
const dec = new TextDecoder();

// Cache for derived keys to avoid repeated expensive PBKDF2 operations
const keyCache = new Map();

// Install event - activate immediately
self.addEventListener('install', event => {
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(clients.claim());
});

// Derive AES-GCM key from password and salt with caching
async function deriveKey(password, salt) {
  const saltKey = Array.from(salt).join(',');
  if (keyCache.has(saltKey)) {
    return keyCache.get(saltKey);
  }
  
  const keyMaterial = await crypto.subtle.importKey(
    "raw", enc.encode(password), "PBKDF2", false, ["deriveKey"]);
  const derivedKey = await crypto.subtle.deriveKey(
    {name: "PBKDF2", salt, iterations: 150000, hash: "SHA-256"},
    keyMaterial,
    {name: "AES-GCM", length: 256},
    false, ["encrypt", "decrypt"]);
  
  // Cache the key for reuse (limit cache size)
  if (keyCache.size >= 50) {
    const firstKey = keyCache.keys().next().value;
    keyCache.delete(firstKey);
  }
  keyCache.set(saltKey, derivedKey);
  
  return derivedKey;
}

// Parse Range header (e.g., "bytes=200-1023" or "bytes=200-")
function parseRangeHeader(rangeHeader) {
  if (!rangeHeader || !rangeHeader.startsWith('bytes=')) {
    return null;
  }
  
  const range = rangeHeader.substring(6); // Remove "bytes="
  const [startStr, endStr] = range.split('-');
  
  const start = parseInt(startStr, 10);
  const end = endStr ? parseInt(endStr, 10) : null;
  
  return { start: isNaN(start) ? 0 : start, end };
}

// Main video request handler
async function handleVideoRequest(request, videoId) {
  try {
    console.log('Service Worker: Handling video request for', videoId);
    
    // Parse Range header for seeking support
    const rangeHeader = request.headers.get('range');
    const range = parseRangeHeader(rangeHeader);
    
    console.log('Service Worker: Range request:', range);
    
    // Get video metadata from main thread (this would need to be passed somehow)
    // For now, we'll return a basic response that indicates the service worker is working
    // In a full implementation, this would need access to the video metadata and chunks
    
    // Create a basic response to indicate service worker is functional
    const response = new Response('Service Worker Active - Video streaming not fully implemented yet', {
      status: 200,
      headers: {
        'Content-Type': 'text/plain',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Range',
      }
    });
    
    return response;
    
  } catch (error) {
    console.error('Service Worker: Video request failed:', error);
    return new Response('Video streaming error', { status: 500 });
  }
}

// Create video stream for range requests
async function createVideoStream(videoMetadata, range, totalSize) {
  console.log('Service Worker: Creating video stream', { range, totalSize });
  
  try {
    // Calculate which chunks are needed for this range
    const neededChunks = calculateChunkRanges(range, videoMetadata.chunks);
    
    const stream = new ReadableStream({
      async start(controller) {
        try {
          for (const chunkInfo of neededChunks) {
            const chunkData = await fetchAndDecryptChunk(chunkInfo);
            if (chunkData) {
              controller.enqueue(new Uint8Array(chunkData));
            }
          }
          controller.close();
        } catch (error) {
          console.error('Service Worker: Stream error:', error);
          controller.error(error);
        }
      }
    });
    
    const start = range?.start || 0;
    const end = range?.end || (totalSize - 1);
    
    return new Response(stream, {
      status: 206,
      headers: {
        'Content-Type': videoMetadata.type || 'video/mp4',
        'Content-Range': `bytes ${start}-${end}/${totalSize}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': (end - start + 1).toString(),
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Range',
      }
    });
    
  } catch (error) {
    console.error('Service Worker: Failed to create video stream:', error);
    return new Response('Stream creation failed', { status: 500 });
  }
}

// Calculate which chunks are needed for a byte range
function calculateChunkRanges(range, chunks) {
  if (!chunks || chunks.length === 0) return [];
  
  const start = range?.start || 0;
  const end = range?.end;
  
  // For now, return all chunks - in a full implementation,
  // this would calculate the exact chunks needed based on byte positions
  return chunks.map(chunk => ({
    ...chunk,
    neededStart: start,
    neededEnd: end
  }));
}

// Fetch and decrypt a single chunk
async function fetchAndDecryptChunk(chunkInfo) {
  try {
    console.log('Service Worker: Fetching chunk:', chunkInfo.chunkIndex);
    
    // This is a placeholder - in full implementation, this would:
    // 1. Fetch the encrypted chunk from GitHub
    // 2. Decrypt it using the stored password
    // 3. Return the decrypted data
    
    // For now, return empty data
    return new ArrayBuffer(0);
    
  } catch (error) {
    console.error('Service Worker: Chunk fetch/decrypt failed:', error);
    return null;
  }
}

// Main fetch event listener
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  
  // Handle video streaming requests
  if (url.pathname.startsWith('/vault-video/')) {
    const videoId = url.pathname.split('/vault-video/')[1];
    console.log('Service Worker: Intercepting video request for:', videoId);
    
    event.respondWith(handleVideoRequest(event.request, videoId));
    return;
  }
  
  // Let other requests pass through
  return;
});

console.log('Service Worker: vault-sw.js loaded successfully');