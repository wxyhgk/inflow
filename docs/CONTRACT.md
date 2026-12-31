# LifeList × StopWatch 接口契约

所有实现以本文件为准。改契约前先告诉协调者。文案一律简体中文，平实、克制。

## 0. 产品原则（会影响代码的部分）

1. **看见自己**：清单 → 选一件今年没做成的遗憾 → 三个问题 → 系统只给「可能的需求」和依据，由本人确认。不诊断、不打分。
2. **遇见另一个自己**：只有「同一种需求 且 同一件想做的事」才算匹配。没有就如实说没有，不凑数，不显示匹配百分比。
3. **双向同意**：匹配前本人主动开启；别人只看得到活动、需求和本人写的一句 `share_note`，永远看不到遗憾程度、探索回答、`statement`。连接、深度链接都要双方同意，任一方随时可退出。
4. **胸前的屏幕朝外**：别人看得见。所以圆屏默认遮挡（`shielded=true`），抬起（`raise`）才显示私人内容，放下（`lower`）立即重新遮挡。
5. **数字人是模拟**：语气必须经本人同意，可随时撤回，撤回立即失效并清除语气特征。每条消息都带「模拟数字人 · 非本人」。不自称真人，不替本人作承诺。
6. **诚实**：对方的回应由演示者点「模拟对方…」触发。硬件、语音识别、AI、真实匹配均未接入，不得暗示已接入。全部人物虚构。

## 1. 数据库（SQLite，`backend/app/schema.sql`）

时间为 ISO-8601 UTC 文本；布尔为 0/1（CHECK）；JSON 列以 `_json` 结尾；开启外键；子表 ON DELETE CASCADE（items→explorations 亦同；match_profiles.exploration_id 亦同）。

- `users`(id PK, display_name, city, bio, avatar_hue INT, is_me, is_fictional DEFAULT 1)；至多一个 is_me=1
- `items`(id PK, user_id, title 非空白, note DEFAULT '', status 'open'|'done', regret_level INT 0..3 DEFAULT 0, target_year INT, activity_key NULL, completed_on NULL, created_at)；done ⇔ completed_on 非空
- `explorations`(id PK, user_id, item_id, status 'active'|'confirmed'|'abandoned', step INT 1..4 DEFAULT 1, candidates_json DEFAULT '[]', confirmed_need NULL, statement DEFAULT '', support_flag DEFAULT 0, created_at, updated_at)；每个 item 至多一个 active；confirmed ⇔ confirmed_need 非空
- `exploration_answers`(id PK, exploration_id, step 1..3, question, answer, created_at, UNIQUE(exploration_id, step))
- `match_profiles`(id PK, user_id, exploration_id NULL, activity_key, need_key, share_note DEFAULT '', active DEFAULT 1, created_at, UNIQUE(user_id, activity_key, need_key))
- `connections`(id PK, requester_id, target_id, activity_key, need_key, status 'pending'|'accepted'|'declined'|'closed', message DEFAULT '', created_at, updated_at)；不能连自己；同一对人（不分方向）至多一条 pending/accepted
- `messages`(id PK, connection_id, sender_id, body 非空白, simulated DEFAULT 0, created_at)
- `deep_links`(id PK, connection_id, status 'invited'|'active'|'declined'|'ended', layer INT 1..4 DEFAULT 1, first_step DEFAULT '', created_at, updated_at)；同一 connection 至多一条 invited/active
- `deep_link_answers`(id PK, deep_link_id, user_id, layer 1..3, answer, simulated DEFAULT 0, created_at, UNIQUE(deep_link_id, user_id, layer))
- `persona_consents`(user_id PK, status 'granted'|'revoked', audience 'self'|'connections', allowed_topics_json DEFAULT '[]', tone_json DEFAULT '{}', granted_at, revoked_at NULL)；revoked ⇒ tone_json='{}' 且 revoked_at 非空
- `twin_messages`(id PK, owner_id, viewer_id, role 'user'|'twin', body, created_at)
- `device_state`(user_id PK, page DEFAULT 'clock', cursor INT DEFAULT 0, shielded DEFAULT 1, muted DEFAULT 0, exploration_id NULL ON DELETE SET NULL, updated_at)
- `device_events`(id PK, user_id, kind, spoken DEFAULT '', created_at) —— 只记事件类型和设备播报，不存语音原文

`db.py`：
```python
def db_path() -> Path                       # config.db_path()
def connect(path=None) -> sqlite3.Connection # Row 工厂、foreign_keys=ON、check_same_thread=False、busy_timeout
def init_db(conn) -> None                    # 幂等建表 + PRAGMA user_version；版本不符时抛出清晰错误
def reset_db(conn) -> None                   # 清空所有业务表（不删文件），重置自增
def is_empty(conn) -> bool
def now() -> str
def row(r) -> dict | None ; def rows(rs) -> list[dict]
```
服务函数**不 commit**；`deps.Conn` 在响应发出前统一提交，异常则回滚。

`seed.py`：`seed(conn) -> None`（要求已建表且为空），`reset_and_seed(conn)`。人物 id 固定，见 §6。

## 2. 服务函数（`backend/app/services/`，第一参数都是 conn，返回 §3 的 JSON 形状）

- `items.py`: `list_items(conn,user_id,status=None,year=None)->list`, `summary(conn,user_id)->dict`, `regrets(conn,user_id)->list`, `get_item(conn,user_id,item_id)`, `create_item(conn,user_id,title,note='',status='open',regret_level=0,target_year=None,activity_key=None)`, `update_item(conn,user_id,item_id,changes:dict)`, `delete_item(...)`
- `explorations.py`: `start(conn,user_id,item_id)`, `get(conn,user_id,exploration_id)`, `answer(conn,user_id,exploration_id,text)`, `confirm(conn,user_id,exploration_id,need_key,statement='')`, `abandon(...)`, `latest_confirmed(conn,user_id)->dict|None`
- `needs.py`: `infer(texts:list[str])->list[candidate]`（恰好 3 个）, `needs_support(text)->bool`
- `matching.py`: `get_profiles(conn,user_id)`, `save_profile(conn,user_id,exploration_id,share_note,active)`, `find_matches(conn,user_id,exploration_id)`, `is_match(conn,user_id,other_id,activity_key,need_key)->bool`
- `connections.py`: `list_connections`, `get(conn,user_id,connection_id)`, `request(conn,user_id,target_user_id,activity_key,need_key,message)`, `simulate_response(conn,user_id,connection_id,accept)`, `close`, `list_messages`, `send_message`, `are_connected(conn,a,b)->bool`
- `deep_links.py`: `current(conn,user_id,connection_id)`, `invite`, `simulate_response`, `answer`, `set_first_step`, `end`
- `twins.py`: `list_twins(conn,viewer_id)`, `get_consent(conn,user_id)`, `grant(conn,user_id,audience,allowed_topics,samples)`, `revoke(conn,user_id)`, `list_messages(conn,viewer_id,owner_id)`, `send_message(conn,viewer_id,owner_id,body)`, `clear_messages(conn,viewer_id,owner_id)`
- `device.py`: `get_state(conn,user_id)`, `handle(conn,user_id,kind,text=None)`, `list_events(conn,user_id,limit=20)`

错误统一 `raise api_error(status, code, message)`（`errors.py`），响应 `{"detail":{"code","message"}}`。不存在或不属于自己 → 404 `not_found`。状态不允许 → 409。未同意 → 403 `consent_required`。校验失败为 FastAPI 422。文本入参去首尾空白、非空、有长度上限（title 80，share_note/message 200，其它 1000）。

## 3. HTTP API（前缀 `/api`；路由模块内写完整路径后缀，`main.py` 统一加前缀）

无登录：当前用户恒为虚构的「我」（`deps.Me` → user_id）。

`GET /health` `{status:"ok"}`；`GET /me` User；`POST /demo/reset` `{ok:true}`；
`GET /meta` `{year, needs:[{key,label,description}], activities:[{key,label}], simulated:[{key,label,detail}]}`（由 main/core 提供）

User = `{id, display_name, city, bio, avatar_hue}`；Tag = `{key,label}`

**清单 items.py**
- Item = `{id,title,note,status,regret_level,target_year,activity_key,activity_label,completed_on,created_at,exploration:{id,status,need:Tag|null}|null}`（取最近一次非 abandoned 的探索）
- `GET /items?status=&year=` → `{items:[Item], summary:{done,open,regrets_this_year}}`
- `GET /items/regrets` → `{year, from_year, items:[Item]}`（今年、open、regret_level≥1，降序）。今年一件都没有时给去年留下的，`from_year` 说明是哪一年的；`year` 总是今年
- `POST /items` 201；`PATCH /items/{id}`；`DELETE /items/{id}` 204。改为 done 自动写今天日期并将 regret_level 归 0；改为 done 或更换 activity 会关闭这件事的匹配，需本人重新开启；改回 open 清空日期。

**探索 explorations.py**
- Exploration = `{id,item_id,item_title,activity_key,status,step,total_steps:3,question|null,answers:[{step,question,answer}],candidates:[{need_key,label,description,reason,evidence:[str]}],confirmed_need:Tag|null,statement,support_notice:str|null}`；step=4 表示三题答完、待确认
- `POST /explorations {item_id}` 201（有 active 或 confirmed 就返回原来那条；item 必须 open，否则 409 `item_done`）；`GET /explorations/{id}`；`POST /explorations/{id}/answers {answer, step?}`（step 与当前题号不符 → 409 `step_changed`）；`POST /explorations/{id}/confirm {need_key, statement?}`（step=4 才行；允许选 8 种需求中任何一种，不限候选）；`POST /explorations/{id}/abandon`
- 命中危机词 → 仍保存回答，但置 support_flag，返回 `support_notice`，停止推进与匹配（answers/confirm/匹配 409 `support_first`），只能 abandon。

**匹配 matches.py**
- Profile = `{id,exploration_id,activity:Tag,need:Tag,share_note,active}`
- `GET /matches/profiles` → `{profiles:[Profile]}`；`PUT /matches/profile {exploration_id, share_note, active}` → Profile（未确认 409 `not_confirmed`；item 没有 activity_key 409 `activity_required`）
- `GET /matches?exploration_id=` → `{profile:Profile|null, matches:[Match], rule:str, simulated:true}`；未开启时 matches 为空且 profile 为 null 或 active=false
- Match = `{user:User, activity:Tag, need:Tag, share_note, twin_available:bool, connection:{id,status}|null}`

**连接 connections.py**
- Connection = `{id,other:User,activity:Tag,need:Tag,status,message,created_at,deep_link_status:str|null,twin_available:bool,letter:int|null}`；`letter` 是对方最近一条来信的编号
- `GET /connections` → `{connections:[Connection]}`；`GET /connections/{id}`；`POST /connections {target_user_id,activity_key,need_key,message}` 201（非当前匹配 409 `not_matched`；重复 409 `already_connected`）；`POST /connections/{id}/simulate-response {accept}`；`POST /connections/{id}/close`（同时结束深度链接）
- Message = `{id,sender_id,mine:bool,body,simulated,created_at}`；`GET /connections/{id}/messages` → `{messages:[Message]}`；`POST` 同路径 `{body}` 201 → `{message:Message, simulated_reply:Message}`（仅 accepted，否则 409 `not_connected`）

**深度链接 deep_links.py**
- DeepLink = `{id,connection_id,status,layer,total_layers:3,layers:[{layer,title,prompt,my_answer|null,their_answer|null}],first_step,simulated:true}`；layer=4 表示三层都完成，可写「一起迈出的第一步」
- `GET /connections/{id}/deep-link` → `{deep_link:DeepLink|null}`；`POST /connections/{id}/deep-link` 201；`POST /deep-links/{id}/simulate-response {accept}`；`POST /deep-links/{id}/answers {answer}`（对方答案只在我答完同一层后出现）；`PUT /deep-links/{id}/first-step {text}`；`POST /deep-links/{id}/end`

**数字人 twins.py**
- Consent = `{status:"none"|"granted"|"revoked",audience|null,allowed_topics:[str],tone_summary:[str],granted_at|null,revoked_at|null}`
- `GET /twins` → `{twins:[{owner:User,is_self,consent:Consent,can_chat,reason:str}]}`（自己 + 已接受连接的人，不论是否同意）
- `GET /twins/me/consent`；`PUT /twins/me/consent {acknowledged:true,audience,allowed_topics:[need_key],samples:[str 1..5条]}`（acknowledged 不为 true → 422）；`DELETE /twins/me/consent` → Consent。samples 只用于提取语气特征，**不落库**。
- TwinMessage = `{id,role:"user"|"twin",body,simulated:bool,label:str|null,created_at}`；`GET /twins/{owner_id}/messages` → `{messages}`；`POST` 同路径 `{body}` 201 → `{message,reply}`；`DELETE` 同路径 204
- 可聊条件：consent=granted 且（自己 或 audience=connections 且已接受连接）。否则 403 `consent_required`。

**设备 device.py**
- DeviceState = `{page,shielded,muted,screen:{title,body,hint,index,count},battery:86,simulated:true}`；page ∈ `clock|items|explore|match|twin`。shielded 时 screen.title/body 只能是通用文字，私人内容不得出现在响应里。
- `GET /device`；`POST /device/events {kind,text?}` → `{state:DeviceState, spoken:str, navigate:str|null, changed:bool, icon:str|null}`；`GET /device/events?limit=` → `{events:[{id,kind,spoken,created_at}]}`
- kind：`tap`(下一条) `double_tap`(执行当前页主操作：items→对当前项开始探索；clock→进入 items) `swipe_left`/`swipe_right`(翻页) `raise`/`lower` `mute`(切换) `voice`(带 text) `moment`(带 text，整句记成一件做过的事，返回新灯的 `icon`)
- `GET /events`：SSE。数据库有任何提交（包括 MCP 等别的进程）就推一次 `change`，页面收到后自己重新读取。
- 每个 Item 带 `scene: {icon, time, weather, people, mood, source}`，没说到的项为 null。`source` 为 `keywords`（本地关键词，当场就有）或 `haiku`（后台补正，存在 `scene_readings`）；**同一件事的 `scene` 可能在一两秒后改变**，会随 `change` 事件通知。图标目录是前后端共用的 `shared/scenes.json`。
- 每个 Item 带 `media: [{id, kind: "image"|"video", mime, url, caption, credit, source_url}]`，可能为空。
- `POST /items/{id}/media?caption=&credit=&source_url=` → 201。请求体就是文件本身，`Content-Type` 为 `image/*` 或 `video/*`；真实类型按文件开头判断。最多 200 MB；413 `too_large`、415 `unsupported_media`、422 `bad_source_url`。不是本人拍的素材要填 `credit`，页面必须显示。
- `GET /media/{id}`：文件内容，支持拖动进度；只有主人能看。`DELETE /media/{id}` → 204。
- `POST /say {text}` → `{spoken, navigate, changed, offer:{item_id,title}|null, record}`（`record` 为 true：没听出要做什么，网页给「做成了／想做」两个按钮，点了走 `POST /items`）：大屏的一句话入口，意图与设备语音相同，不遮挡，也不改变设备所在页面。听不出意图时只引用原话回应，`offer` 是提议开始探索的事项。
- 在大屏打开的探索会同步为设备上的当前探索（`device.follow`）。
- voice 意图：「记下/我想 X」新增；「完成了 X」标完成（找不到就说找不到）；「遗憾/探索」对最遗憾一项开始探索；「谁和我一样/匹配」；「和另一个我聊聊/数字人」；「回到首页」。在 explore 页其它话=回答当前问题；在 twin 页其它话=发给自己的数字人。muted 时拒绝 voice（正常 200，spoken 说明已静音）。shielded 时 spoken 也不得含私人内容。设备上不能确认需求、发起连接——需要到大屏本人确认。
- navigate 为前端 hash 路径，如 `/explore/3`、`/match/3`、`/twin/1`、`/list`。

### 邻岛
`GET /api/neighbours` → `{neighbours:[{id, name, tie, tie_id, count, things}]}`，越亲近越靠前，每人只出现一次。`tie` 是 `couple`、`family`（`tie_id` 是关系的编号）或 `friend`（连接的编号）。普通连接的 `things` 是 null，只有做成的件数；在一起、一家人才有 `[{id, icon, done}]`，对方藏起来的不给。连接过、又是 `friends` 的仍叫 `friend`，但有 `things`；`friends` 里还没连接的人不在里面。标题谁的都不给。更亲近的人由那个功能自己听 `neighbours_wanted` 报上来，拿掉「在一起」照样有普通连接的邻岛。

### 现场的真人（`run.py --lan`）
`GET /api/health` → `{status, service:'lifelist', id}`：`id` 对同一台电脑的同一个数据库不变，地址变了也能认出来。
没加入的请求返回 401 `join_first`。令牌放在 cookie `lifelist_person`，App 用请求头 `X-LifeList-Person`。
- `GET /api/join` → `{notice}`；`POST /api/join {name}` → 201 `{user, token}`；`PATCH /api/me {name}` 改自己的名字，清单和令牌不变（这台电脑的主人 403）；`DELETE /api/me` 离开并删掉全部内容
- `GET /api/mylink` → `{id, url, borrowed}`：自己固定的链接，`url` 后面可以直接接 `#/wall/四位数`，没开局域网是 null；主人的只有在这台电脑上、不带令牌才给，否则 403 `owner_only`
- `POST /api/mylink {id, switch?}` → `{user}`，并种下 cookie。只看 id 最后 8 位；认不出 404 `bad_link`，同一来源 10 分钟错 10 次后 429 `link_limit`，两种都只说「这个链接用不了。」；这里已经是另一个人 409 `someone_else`，本人点头后带 `switch:true`。打开网址本身不改变什么，访问日志里不留 id
- `DELETE /api/mylink`：这台电脑换回主人
- `GET /api/door`（只有这台电脑的主人）→ `{url, people:[{user, count, here}]}`：`url` 是扫码进来的地址，取实体网卡的 IP；没开 `--lan` 或没连网时是 null
- `GET /api/nearby` → `{people:[{user, lamps, connection}], same_wish}`；`POST /api/nearby/{id}/hello {message?}` → Connection
- Connection 多出 `real`、`incoming`，`activity` 和 `need` 可能是 null；`POST /api/connections/{id}/respond {accept}` 只有收到的人能用
- DeepLink 多出 `incoming`；`POST /api/deep-links/{id}/respond {accept}`；真人之间两边都答完才进入下一层
- 对真人调用 `simulate-response` 返回 403 `real_person`；给真人写信时 `simulated_reply` 是 null

### 在一起、一家人、朋友
只能是现场的真人，都要本人答应；`couple` 要先认识，`family` 和 `friends` 可以直接邀请现场的人，规则一样，最多 12 人。只是打过招呼的（已接受的 connection）不算 `friends`。
- `GET /api/bonds` → `{bonds:[Bond]}`；`POST /api/bonds {kind:"couple"|"family"|"friends", name?, people:[id]}`；`POST /api/bonds/{id}/invite {person}`
- `POST /api/bonds/{id}/answer {accept}`、`POST /api/bonds/{id}/leave {hide_mine?}` → `{bond: Bond|null}`（null：没答应或撤回了，两边都不留）
- 后台规定的关系（只有主人；存在数据库旁边的 `ties.json`，不进数据库；只决定拼屏画面和叫法，不让人互看清单）：`GET /api/ties` → `{people:[User], ties:[{id, kind, people:[User]}]}`；`POST /api/ties {kind:"couple"|"family"|"friends", people:[id]}`，同样几个人再定一次就是改；`DELETE /api/ties/{id}`
- `POST /api/bonds/{id}/put-away {on}`：只是自己不看，别人不受影响。`POST /api/bonds/{id}/items/{item_id}/hidden {on}`：自己的某件事不给看，分开后也能改。
- Bond：`{id, kind, name, state, put_away, people:[{user, state}], items:[{id, title, status, completed_on, by, hidden, scene}]}`。`state` 是对我来说：`invited` 等我答应、`waiting` 等对方、`together`、`memory` 已是回忆。
- `bonds.between(conn, user_ids)`：这几个人是 `self`（同一个人）、`couple`、`family`、`friends`，还是 None（没说过）。后台规定的先算，再看双方都答应、还在一起的；两两之间取最亲近的，几个人合起来取最远的。拼屏用它挑画面。
- 答应后清单默认互相看得到，只有标题、进度和画面，没有备注、遗憾程度和探索过程。答应前的页面要写明这一点。两个人里有一个离开，两边都成为回忆；一家人和朋友里只有离开的人是。回忆里只有分开之前写下的事，但那些事之后改了标题或点亮，对方仍会看到。

### 交换名片
两边都点了「交换」，才看得到对方写的那一句。只有真人能换，对方要在现场或已经认识；自己、虚构人物、陌生编号一律 404。存在数据库旁边的 `cards.json`（0600），不进数据库、日志、后台和大屏，不发给 AI；人离开或演示重置就清掉。
- `GET /api/cards` → `{mine:{user, text|null}, people:[{user, state, at, told, text?}]}`。`text` 为 null 是还没写过，空串是只给名字；`people[].text` 只有 `swapped` 才有。`state`：`waiting` 等对方、`asking` 对方想换、`swapped` 换到了、`declined` 对方说不用了（不能再问，对方可以改主意）
- `PUT /api/cards/mine {text}` 最多 80 字；`POST /api/cards/{id} {text?}` 我愿意给，对方先点过就换成了
- `POST /api/cards/{id}/refuse`；`POST /api/cards/{id}/told`（提示弹过了，或换到的看过了，不再弹）；`DELETE /api/cards/{id}` 收回，两边都看不到

### 一句话
`GET /api/quotes/today` → `{quote}`，字段同下。还有三件以上没做时给一句打气的话，一人一天一句；清单里有亲人离世、重病这样的事时是 null。

`GET /api/items/{id}/quote?skip=id,id` → `{quote: null | {id, text, author, era, work, origin, translation, source_url, verified}}`。`skip` 是看过的句子，用来换一句。没有贴切的、或者写到重病、伤害等沉重的事时是 null，界面什么也不显示，不要用别的句子补上。`verified: false` 是网传，显示时写「网传」。句子在 `shared/quotes.json`，只用本机规则挑。

### 惊喜
- `GET /api/bonds/{id}/surprises` → `{surprises:[Surprise]}`；`POST` 同一地址包一份（只能在一起时，上一份没人拆就 409 `still_wrapped`）；`POST …/surprises/{id}/open` 拆开，只算自己拆了。
- Surprise：`{id, made_by, made_at, opened_by:[user_id], inside: null | {form, name, seed, made_of:[{title, by, icon}]}}`。自己没拆之前 `inside` 是 null，包的人也一样。`form` 是 `lantern music_box snow_globe paper_boat tiny_house kite star clock` 之一，画面由前端按 `form` 和 `seed` 用算法画。
- 只用大家互相开放的事，后来藏起来的会跟着消失。没有接任何商家。

### 拼屏（只在内存里）
`GET /api/walls/clock` → `{now}` 毫秒；`POST /api/walls {name,width,height,mm,lift?}` → `{device_id, wall}`；`POST /api/walls/{code}/devices` 同样的内容加入；`PATCH`、`DELETE …/devices/{id}`；`POST …/devices/{id}/move {step:-1|1}`；`POST …/arranging {on}`；`POST …/ripple {x}`；`GET …/devices/{id}/events`（SSE `wall`，内容是整个 wall）。
wall：`{code, seed, epoch, lamps:[图标], devices:[{id,name,width,height,mm,lift}], arranging, ripple:{x,at}|null, show, host, spins}`，`devices` 的顺序就是从左到右。画面不经过服务，各屏按同一个时钟和 `seed` 自己算。

一起玩什么（`show`：`walk` 长画面、`heart` 一颗心、`train` 火车、`table` 圆桌、`ring` 一个圈；`POST /api/walls` 可带，默认 `walk`）：
- `POST …/show {show}` → wall。只有 `host`（开屏的那块，走了就轮到最左边的）能换，别人 404；换了大家重新点。
- `GET …/devices/{id}/mine` → `{things:[{id, icon}]}`，自己能点的最多 7 件，只给自己那块屏。没做成的、对谁藏起来的都不在里面。
- `POST …/devices/{id}/bring {item_id|null}` → wall。点一座自己的楼：带这一件，同时报数——第一个点的排最左，依次往右。换一件不改次序；都点过了（至少两块屏）就自动开始。`null` 是一件都没做成的人带的小苗。`DELETE` 同一地址收回。
- device 多三项：`tint` 第几种颜色（0–7，换位置不变），`thing` 本人点的那一件的图标，`called` 什么时候点的。别的屏能知道的只有这些。
- `POST …/spin {by}` → 204，圆桌转几格；`spins:[{by, at}]`。
- 中途有人加入就回到等人点的时候，点过的还算数。`POST …/arranging {on:false}` 是不等了先开始，也是重播。
- 五子棋：`game = {sides:[{id,tint,thing}], stones:[{c,r,at}], won:{side,cells,at}|null, rounds}`。`POST …/stones {c,r,n}` 下第 n 手（n 对不上就当没点），`DELETE …/stones/last` 悔棋。棋子归轮到的那一方，不看是哪块屏点的。
- 一起闯：`game = {floor, phase: map|play|pick|over, heroes, foes, rocks, hearts, door, fx, over, moves}`，规则在 `services/rogue.py`（公开网页的同一套在 `frontend/demo/rogue.js`，改了要一起改）。`phase=map` 时由画面 `POST …/floor {screens:[{id,cells}]}` 说哪块屏有哪些格子，先到的算数；`POST …/devices/{id}/step {right,up}` 只能动自己那块屏的小人；`POST …/devices/{id}/pick {perk}` 三选一。中途来的人直接加入，走的人退出。
- `GET /api/walls/nearby` → `{walls:[{code, show, tints}]}`，正等人进来的、自己或已连接的人开的。
- 网页地址 `#/wall/四位数` 直接加入，二维码里就是它。加一种玩法见 `frontend/src/wall/shows/index.js`。分开后留下的记在浏览器的 `lifelist.met`，没有存进数据库。

自动感应的插口（还没有接任何一种真的感应，目前靠手动排）：
- `POST …/devices/{id}/sensed {to, dx, dy?}` → wall。意思是：`to` 那块屏的中心在我右边 `dx` 毫米（左边为负），下沿高 `dy` 毫米。服务据此重排；没感应到的屏留在原位。手动挪过的屏以手动为准，直到又被感应到。`arranging` 为 false 时不动。
- `POST …/devices/{id}/signal {data}` → 204。给其他屏传一句暗号（最多 4000 字），对方从 `events` 收到 `signal` 事件 `{from, data}`。服务不看内容，用来交换感应需要的令牌或时间。
- 网页里加一种感应：在 `frontend/src/wall/sensors/` 写一个文件，加进 `SENSORS`。原生 App 直接调上面两个接口。

### 本机模型（`LIFELIST_MODELS=1`，`run.py` 默认打开）
`POST /api/listen`（WAV）→ `{text, tone, seconds}`；`POST /api/talk {text, history}` → SSE。没有模型 501，排队太长 503。

### 实时语音（有 `backend/data/openai_key` 才有）
主人和现场加入的人都能用；还没加入时 `ready` 是 false，后两个接口返回 401。
- `GET /api/live` → `{ready}`：false 时网页不显示入口
- `POST /api/live/call {sdp}` → `{sdp, seconds, support}`：替网页和 GPT-Live 建一次 WebRTC 通话；`seconds` 是单次最长，由网页挂断；`support` 是求助信息原文。没有密钥 501 `no_live`；每人 10 分钟 10 次、所有人一天 600 次，超过 429 `live_limit`；`live_key`、`live_quota`、`live_region`、`live_busy`、`live_refused` 是 502，`live_offline` 是 504
- `POST /api/live/pick {said:[{me,text}], noted:[str]}` → `{items:[{title,done}], support: str|null}`：GPT-Live 发来 `session.delegation.created` 时，由 Claude Haiku 5.5 挑出要记的事，最多 3 件；只挑不记，不保存。没有 Claude 密钥 501 `no_pick`，没挑成 502 `pick_failed`
- `POST /api/live/heard {text}` → `{support: str|null}`：听到的话要不要停下来给求助信息，不保存
- 挑出来的事由网页走 `POST /api/items`，和手写的一样被检查；`support` 不为空就停下谈话并显示

### 听懂聊天里的一句话

- `GET /api/reply` → `{ready}`：有没有接 Claude
- `POST /api/reply {said:[{me,text}]}` → `{support, items:[{title,done}], name, do:"none"|"link"|"nearby"|"leave", say}`：最多 20 句，最后一句是刚说的。只判断，不记、不保存。没有密钥 501 `no_reply_model`，没读出来 502 `reply_failed`

### 微信和 QQ 机器人（`run.py --bots`）
后端带起一个独立进程（`python -m channels serve`），用管道问它；后端退出，它跟着退出。
- `GET /api/bots` → `{platforms:[{id, label}]}`：没打开、或还没加入时是空的
- `POST /api/bots/scan {platform:"weixin"|"qq", guest?}` → Scan，换一张新码；`GET /api/bots/scan?platform=&guest=` → Scan，看进展；`POST /api/bots/scan/digits {platform, digits, guest?}` 填手机上的数字。两个平台各有一张码，互不影响。没加入 401；没打开 503 `no_bots`；每个平台 10 分钟超过 10 张（现场的人 80 张） 429 `scan_limit`
- Scan：`{platform, state, url, note}`。`state` 是 `none loading waiting scanned pin done expired failed`；`url` 是二维码的内容，只在扫完之前有。不含任何凭据
- 扫码的人记进提问者自己的清单。`guest: true` 只有电脑主人能用：给没加入的人扫，他发第一句话时自动加入
- `POST /api/picks {lines:[str]}` → `{things:[{title, status}]}`：从本人说的几句话里挑出最多三件，用本机模型，不保存也不记下。求助 422 `support_notice`，没有模型 501

## 4. 前端（React 19，JSX，无 TypeScript；组件库 Base UI 只在 `src/ui/` 里用）

Hash 路由：`#/tree`（首页）`#/list` `#/explore/:explorationId` `#/match`(列出 profiles/最近确认的探索) `#/match/:explorationId` `#/connections` `#/connections/:id` `#/twin` `#/twin/:ownerId` `#/about`

`src/lib/api.js`：`export const api`，方法（失败抛 `ApiError{status,code,message}`）：
`health meta me reset` · `listItems({status,year}) regrets() createItem(b) updateItem(id,b) deleteItem(id)` · `startExploration(itemId) getExploration(id) answerExploration(id,step,answer) confirmExploration(id,{need_key,statement}) abandonExploration(id)` · `matchProfiles() saveProfile({exploration_id,share_note,active}) matches(explorationId)` · `connections() connection(id) connect(b) simulateConnection(id,accept) closeConnection(id) messages(id) sendMessage(id,body)` · `deepLink(connectionId) inviteDeep(connectionId) simulateDeep(id,accept) answerDeep(id,answer) firstStep(id,text) endDeep(id)` · `twins() myConsent() grantConsent(b) revokeConsent() twinMessages(ownerId) sendTwin(ownerId,body) clearTwin(ownerId)` · `device() deviceEvent(kind,text) deviceEvents(limit)`

`src/lib/app.jsx`：`useApp()` → `{meta, me, version, bump(), toast(text,tone?), navigate(path), needLabel(key), activityLabel(key)}`；`useLoad(fn, deps)` → `{data,error,loading,reload,setData}`（自动随 `version` 重新加载，重载时保留旧 data，忽略过期响应）。
任何写操作成功后调用 `bump()`；设备面板也会 bump，视图因此自动刷新。

`src/ui/`：`Button({variant:'primary'|'quiet'|'danger',busy,...})` `SimTag({children='模拟'})` `Notice({tone:'info'|'warn'|'support',title,children})` `Field({label,hint,error,children})`(自动关联 label) `Avatar({user,size})` `Empty({title,children,action})` `Loading()` `ErrorNote({error,onRetry})` `PageHeader({title,lead,children})` `Chip({tone,children})` `Confirm({open,title,body,confirmLabel,onConfirm,onCancel,danger})`

一个功能是 `src/` 下的一个目录，只在 `src/features.js` 登记一次；它的地址、导航、要放进别人页面的部件和自己的接口都写在自己目录里，写法见 `features.js` 开头。功能之间不互相引用，怎么拆见 [MODULES.md](MODULES.md)。

样式跟着功能放，类名带功能前缀，颜色只用变量。

### 视觉

**骨架与长相分开。** 页面只写位置和大小；长什么样由下面几块决定，各自能单独换：

| 想换什么 | 改哪里 |
|---|---|
| 颜色、圆角、字体 | `src/themes/<主题>/tokens.css`；页面样式只用 `var(--…)`，不写颜色 |
| 按压、弹出等界面动效的参数 | `src/themes/<主题>/motion.js`；换算和「减少动态效果」只在 `src/motion/` |
| 图标的底色和换色 | `src/themes/<主题>/icons.js` |
| 画布配色、用哪些层、演哪些幕、各多久 | `src/themes/<主题>/tree.js` 的 `colors / layers / timeline` |
| 某一段动画怎么画 | `src/stage/acts/`（松手后的一幕）或 `src/stage/layers/`（一直在的一层），一个文件一段 |
| 做过的事长成什么形状 | `src/forms/<形式>/`，与主题任意搭配 |
| 按钮、对话框、下拉等组件 | `src/ui/`，唯一能引用 `@base-ui/react` 的地方；视图只从 `ui/index.js` 引用 |

- **新主题**：复制 `src/themes/dusk/`，改 `index.js` 的 `id`、`name`，把 `tokens.css` 选择器里的主题名换掉，填好值，再到 `src/themes/index.jsx` 登记。
- **新形式**：在 `src/forms/` 新建文件夹，按 `forms/index.js` 开头的说明导出，再登记。`layout(n)` 必须是 `layout(n+1)` 的前缀。
- **新的一幕**：在 `src/stage/acts/` 写 `{id, seconds, overlap?, start?, draw, end?}`，从 `acts/index.js` 导出，放进主题的 `timeline`。字段说明在 `src/stage/stage.js` 开头。
- 登记之后，`npm --prefix frontend test` 的通用检查会自动覆盖它们。

**一片天光贯穿全程。** 背景是主题的 `Backdrop`，两个主题目前都用 `src/backdrops/Sky.jsx`：WebGL 实时画出黎明前的山顶，太阳的高度就是走到了哪一步；遇见同频的人时出现第二团光，走近、重叠。每个视图用 `useMood({dawn, meet, calm, side, bare})` 说明自己的气氛，打字和得到回应时用 `pulse()`。没有 WebGL 时显示静态夜空；减少动态效果时不循环，只在天色改变时重画。

- 默认主题「晴天」：明亮的多巴胺色，跟着真实钟点变白天和夜晚，`tokens.css` 里有两套。「夜色」：底色近黑的蓝绿，字是暖白，强调色只有晨光的橙黄。「多巴胺」：夜色底不变，强调色与图标换成橘黄绿蓝粉。主题的 `hour` 是定死的钟点，不写就跟着时间走。
- 默认形式「岛屿小镇」：自带引擎（`Stage`），天空也由它管（`sky: true`）；画不了 WebGL2 的机器上 `usable()` 为假，退回小树。形式的全部字段见 `src/forms/index.js` 开头。
- 岛的地形来自做过的事：`forms/island/lands.js` 把每类事归到一片地（山野、海边、在意的人、书与画、院子、街巷），同一片往同一个方向长。地形和邻岛的参数都在 `forms/town/style.js`。
- 地图上的字在 `forms/town/signs.js`：远看一片地一块牌，走近了写标题，同名的合成一块并写次数。邻岛和桥在 `forms/island/neighbours.js`。
- iOS 用的 `town.core.js` 由 `forms/town/core.js` 打包（`node lab/build.mjs`），和网页是同一份源码。
- **任何主题里，紫色都只留给「模拟」标识。**
- 大标题和当下最重要的一句话用 `--serif`，其它用 `--sans`。一屏只突出一件事。
- 文字不能压在太阳上：宽屏把太阳放到右侧，窄屏压暗画面。
- 不用毛玻璃、emoji 图标、成排的圆角卡片。
- 可键盘操作、焦点可见、375px 宽可用。

**点开一件事**（`src/memory/`）：从它所在的圆展开成整个画面，放标题、日期、备注和照片／视频；没有素材时放大那枚景象图。素材有 `credit` 时必须显示来源。

图标的画法见 [`frontend/src/icons/SPEC.md`](../frontend/src/icons/SPEC.md)。

## 5. 分工

一个模块同一时间只有一个人改；发现别人模块的问题就写在汇报里。模块划分见 [MODULES.md](MODULES.md)。

## 6. 虚构数据

`target_year` 用 `clock.current_year()`，不写死年份。人物全部虚构，bio 里写明「虚构人物」。

- 1 林晚（我，杭州）：≥4 件已完成、≥5 件未完成；今年遗憾里 `regret_level=3` 恰有一件：「和爸爸一起看一次山顶日出」activity `sunrise_hike`；另有 `write_story`、`solo_trip` 等。没有预置探索、profile、consent、连接。
- 2 周屿：`sunrise_hike`+`companionship`，consent granted/connections（主线对象）
- 3 沈禾：`sunrise_hike`+`companionship`，未同意数字人（无记录）
- 4 陈默：`sunrise_hike`+`courage`（同事不同需求，不应与 companionship 匹配）
- 5 许知夏：`write_story`+`expression`，consent granted/connections
- 6 顾遥：`solo_trip`+`freedom`，consent revoked
- 7 唐一苇：`learn_instrument`+`companionship`（同需求不同事，不应匹配）
- 8 江念：`sunrise_hike`+`companionship` 但 profile active=0（不应出现）
- 可再加 2–4 人覆盖其它组合，但不得改变以上结论。

tone_json 形状：`{"openers":[str],"particles":[str],"closers":[str],"sentence":"short"|"long","summary":[str]}`，另可有 `"marks":[str]`（标点习惯）。
