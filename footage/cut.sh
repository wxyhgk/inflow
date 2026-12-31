#!/bin/bash
# 粗剪：一张表出两个版本（16:9、9:16）和一份字幕。换素材只改下面的表。
# 用法：bash footage/cut.sh
set -euo pipefail
cd "$(dirname "$0")"

# 列：编号 | 原片（raw/ 下） | 起点秒 | 秒数 | 16:9 裁切 | 9:16 裁切 | 版式 | 接下一段的转场 | 字幕
# 裁切写 宽:高:左:上（按原片像素）；版式 full=铺满，window=小窗加虚化底（给低清素材用）
# 转场：cut=硬切，fade=叠化。总长 = 秒数之和。
TABLE='
8|8-黄山云海.webm|0.4|3|472:265:168:20|472:265:168:20|window|fade|元旦，山上全是云。
7|7-云南雪山日出.mp4|26|5|1920:1080:560:120|810:1440:1541:0|full|cut|清晨，雪山先亮了。
2|2-玄武湖晨跑.mp4|0.2|5|2560:1440:0:0|810:1440:960:0|full|cut|花开的时候，开始跑步。
4|4-朱家角坐船.mp4|4|5|1920:1080:350:360|810:1440:1010:0|full|fade|船摇得很慢，我们也不急。
5|5-西安城墙.mp4|0.5|4|2560:1440:0:0|810:1440:875:0|full|cut|城墙比想的还高。
1|1-紫霞湖过石墩.mp4|4|5|2560:1440:0:0|810:1440:390:0|full|fade|牵着手，一块石头一块石头地过。
3|3-石臼湖日落.mp4|17|5|1080:608:0:620|1080:1920:0:0|full|end|太阳快落了，这一年也快过完了。
'
FADE=0.6
GRADE='eq=saturation=0.88:contrast=1.02,colorbalance=rs=0.02:bs=-0.02:rm=0.03:bm=-0.03:rh=0.02:bh=-0.03'
NOTE='多段公开素材拼成的虚构的一年，不是真实用户。黄山画面：中国新闻网，CC BY 3.0，有裁剪、调色。其余画面：Pexels。'
FF='nice ffmpeg -v error -y -nostdin'
ENC='-an -c:v h264_videotoolbox -pix_fmt yuv420p'

tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
mkdir -p cut
rows() { printf '%s\n' "$TABLE" | sed '/^ *$/d'; }
calc() { awk "BEGIN{printf \"%.3f\", $1}"; }
stamp() { awk -v t="$1" 'BEGIN{ms=int(t*1000+.5);printf "%02d:%02d:%02d,%03d",ms/3600000,ms/60000%60,ms/1000%60,ms%1000}'; }

render() { # 名字 宽 高 用第几列裁切
  local name=$1 W=$2 H=$3 col=$4 n=0 inputs='' graph='' prev='' pos=0 last=''
  while IFS='|' read -r id file ss dur c16 c9 mode trans text; do
    local crop len fit
    crop=$([ "$col" = 5 ] && echo "$c16" || echo "$c9")
    len=$dur; [ "$trans" = fade ] && len=$(calc "$dur+$FADE")
    if [ "$mode" = window ]; then
      local ww=$(( W > H ? 1180 : W ))
      fit="crop=$crop,split[a][b];[a]scale=$W:$H:force_original_aspect_ratio=increase,crop=$W:$H,gblur=sigma=40,eq=brightness=-0.08[bg];[b]scale=$ww:-2:flags=lanczos[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2"
    else
      fit="crop=$crop,scale=$W:$H:force_original_aspect_ratio=increase:flags=lanczos,crop=$W:$H"
    fi
    $FF -ss "$ss" -i "raw/$file" -t "$len" -filter_complex "$fit,$GRADE,fps=30,setsar=1,format=yuv420p" $ENC -b:v 20M "$tmp/$name-$n.mp4" </dev/null
    inputs="$inputs -i $tmp/$name-$n.mp4"
    graph="$graph[$n:v]trim=duration=$len,setpts=PTS-STARTPTS,fps=30,settb=1/30[s$n];"
    if [ $n = 0 ]; then prev=s0
    elif [ "$last" = fade ]; then graph="$graph[$prev][s$n]xfade=transition=fade:duration=$FADE:offset=$pos[j$n];"; prev=j$n
    else graph="$graph[$prev][s$n]concat=n=2:v=1:a=0,fps=30,settb=1/30[j$n];"; prev=j$n; fi
    pos=$(calc "$pos+$dur"); last=$trans; n=$((n+1))
  done < <(rows)
  $FF $inputs -filter_complex "$graph[$prev]fade=t=in:d=0.6,fade=t=out:st=$(calc "$pos-0.8"):d=0.8[v]" -map '[v]' \
    $ENC -b:v 10M -movflags +faststart -metadata comment="$NOTE" "cut/$name.mp4"
}

subtitles() {
  local n=0 pos=0
  : > cut/一年.srt
  while IFS='|' read -r id file ss dur c16 c9 mode trans text; do
    n=$((n+1))
    printf '%d\n%s --> %s\n%s\n\n' $n "$(stamp "$(calc "$pos+0.4")")" "$(stamp "$(calc "$pos+$dur-0.2")")" "$text" >> cut/一年.srt
    pos=$(calc "$pos+$dur")
  done < <(rows)
  printf '%s\n' "$NOTE" > cut/说明.txt
}

subtitles
render 一年-16x9 1920 1080 5
render 一年-9x16 1080 1920 6
