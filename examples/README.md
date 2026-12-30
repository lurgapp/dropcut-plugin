# Examples

Dropcut Studio does not commit sample video/audio binaries to keep the repository lightweight and license-clean.

## Generate a Local Demo Project
```bash
node apps/mcp-plugin/dist/src/cli.js init \
  --project examples/demo.lurgcut.json \
  --name "Demo Project" \
  --aspect 9:16 \
  --style creator
```

Or open the web editor (`npm run dev --workspace=@dropcut/editor-web`) — it launches immediately with an in-memory interactive demo timeline (*Tokyo Night Ride*).

## Generate a Synthetic Test Video with FFmpeg
```bash
ffmpeg -y \
  -f lavfi -i testsrc=duration=3:size=1280x720:rate=30 \
  -f lavfi -i sine=frequency=440:duration=3 \
  -c:v libx264 -preset veryfast -pix_fmt yuv420p \
  -c:a aac examples/sample.mp4
```

Then scan the folder via `media-worker` or the **Media Bin** folder input in the web editor.
