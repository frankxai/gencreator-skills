# Environment check

Real command output from a scheduled Claude Code cloud session, 2026-12-26T02:29:03Z. FFmpeg was already installed, so neither apt nor the imageio-ffmpeg wheel was needed.

## Node and Python

```text
$ node --version
v22.24.0
$ npm --version
10.9.9
$ python3 --version
Python 3.13.18
```

## FFmpeg

```text
$ command -v ffmpeg ffprobe
/usr/local/bin/ffmpeg
/usr/local/bin/ffprobe
$ ffmpeg -version | head -1
ffmpeg version 6.1.1-3ubuntu5 Copyright (c) 2000-2023 the FFmpeg developers
$ ffmpeg -hide_banner -filters | grep -E ' (ass|subtitles|zoompan|loudnorm|drawtext) '
 ... loudnorm          A->A       EBU R128 loudness normalization
 ... ass               V->V       Render ASS subtitles onto input video using the libass library.
 T.C drawtext          V->V       Draw text on top of video frames using libfreetype library.
 ... subtitles         V->V       Render text subtitles onto input video using the libass library.
 ... zoompan           V->V       Apply Zoom & Pan effect.
$ ffmpeg -hide_banner -encoders | grep -E ' (libx264|aac) '
 V....D libx264              libx264 H.264 / AVC / MPEG-4 AVC / MPEG-4 part 10 (codec h264)
 V....D libx264rgb           libx264 H.264 / AVC / MPEG-4 AVC / MPEG-4 part 10 RGB (codec h264)
 A....D aac                  AAC (Advanced Audio Coding)
$ dpkg -S /usr/bin/ffmpeg; ls -l /usr/local/bin/ffmpeg
ffmpeg: /usr/bin/ffmpeg
-rwxr-xr-x 1 root root 1587 Jan  2  1980 /usr/local/bin/ffmpeg
```

## Headless Chromium and WebGL

```text
$ cd <scratch> && node gl.cjs
chromium 159.0.8154.112 args [] {"webgl":{"renderer":"ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)","pixel":[255,0,0,255]},"webgl2":{"renderer":"ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)","pixel":[255,0,0,255]}}
chromium 159.0.8154.112 args ["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"] {"webgl":{"renderer":"ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)","pixel":[255,0,0,255]},"webgl2":{"renderer":"ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)","pixel":[255,0,0,255]}}
```

## Fonts

```text
$ fc-list | wc -l
119
$ fc-list : family | cut -d, -f1 | sort -u | paste -sd, | sed 's/,/, /g'
Bitstream Charter, Caladea, Carlito, Courier 10 Pitch, DejaVu Sans, DejaVu Sans Mono, DejaVu Serif, FreeMono, FreeSans, FreeSerif, IPAGothic, IPAPGothic, Inter, Inter Display, JetBrains Mono, Liberation Mono, Liberation Sans, Liberation Serif, Loma, Noto Color Emoji, OpenSymbol, Unifont, Unifont CSUR, Unifont Sample, Unifont Upper, Unifont\-JP, WenQuanYi Zen Hei, WenQuanYi Zen Hei Mono, WenQuanYi Zen Hei Sharp
```

A `000` code means the network policy refused the host.

## Hosts

```text
$ for h in registry.npmjs.org pypi.org github.com fonts.googleapis.com huggingface.co re.jrc.ec.europa.eu; do printf "%s " $h; curl -s -o /dev/null -m 15 -w "http=%{http_code} proxy_connect=%{http_connect}\n" https://$h/; done
registry.npmjs.org http=200 proxy_connect=000
pypi.org http=200 proxy_connect=000
github.com http=400 proxy_connect=200
fonts.googleapis.com http=404 proxy_connect=200
huggingface.co http=000 proxy_connect=403
re.jrc.ec.europa.eu http=000 proxy_connect=403
$ curl -s -m 15 -o /dev/null -w "fonts css: %{http_code}\n" "https://fonts.googleapis.com/css2?family=Inter"
fonts css: 200
$ curl -s -m 15 -o /dev/null -w "npm hyperframes: %{http_code}\n" https://registry.npmjs.org/hyperframes
npm hyperframes: 200
$ git ls-remote https://github.com/frankxai/gencreator-skills refs/heads/main
80fe5a5abd824f74e85737522632423bbae786da	refs/heads/main
```

## Pull requests

`gh api repos/frankxai/gencreator-skills` reports push and admin permission. Only the REST API works here (`gh api`), not `gh pr`. No pull request was opened from this branch by design. The first real attempts worked: drafts 18 and 19 were opened with `gh api repos/{owner}/{repo}/pulls`. Branch names starting with `claude/` were accepted.

Hosts also refused: apify.com, docs.apify.com, api.apify.com, www.facebook.com, help.instagram.com, images.unsplash.com. raw.githubusercontent.com answers.
