# 模块怎么拆

规矩由 `backend/tests/modules/` 检查，违反了测试就不过。

## 三层，只往下引用
1. **底层**：`users`（一个人对外的样子）、`pairs`（两个人认不认识）、`scenes`、`needs`、`media`，谁都能用。
2. **主线**：`items → explorations → matching → connections → deep_links`，加上 `people`、`insight`。主线不引用任何附加功能。
3. **附加功能**：`twins`、`device`、`walls`、`bonds`、`surprises`、`quotes`、`voice`、`talk`、`live`、`picks`（从聊天里挑事）、`mylink`（自己的链接）和 `bots`（微信、QQ）等。删掉任何一个，主线照常；测试会在副本里把它们全删掉再走一遍。

## 加一个功能
1. `backend/app/services/名字.py` 写规则，`backend/app/routers/名字.py` 写接口（里面要有 `router`）。放进去就自动接上，不改 `main.py`。启动时要准备的写成 `prepare()`。
2. 要存数据就在 `schema.sql` 加自己的表，这是唯一要改的公共文件。每张表只有一个模块能写，别的模块只能读。
3. 需要用到另一个附加功能时，写进测试里的 `TOGETHER`。

附加功能装不上只停它自己，原因在日志里；主线装不上会当场报错。

## 告诉别的模块：`hooks.py`
一件事发生了就 `emit`，关心的模块用 `on` 听。发的人不知道谁在听，听的人在同一个事务里执行。现有的都写在 `hooks.py` 开头：`item_changed`、`exploration_started`、`connection_closed`、`person_left`、`demo_reset` 等。

## 网页也是三层
规矩由 `frontend/tests/` 从源码里读出来检查。

1. **底层**：`lib`、`motion`、`icons`、`stage`（画布引擎）、`ui`、`backdrops`、`themes`。
2. **形式**：`forms`，做过的事长成什么样，互相可换。
3. **功能**：`home`、`list`、`explore`、`match`、`connections`、`twin`、`people`、`memory`、`say`、`talk`、`live`、`calm`、`quotes`、`bonds`、`surprises`、`device`、`wall`、`bots`、`mylink`、`cards`、`about`。功能之间不互相引用。

加一个功能：新建目录，写 `index.js`，在 `src/features.js` 登记。删一个功能：删目录和登记。要放进别人页面的东西，用 `lib/parts.jsx` 的插槽。

现有的插槽：`page.join`、`page.corner`、`page.toast`（整个页面）；`home.hint`（首页提示行）；`memory.words`（点开一件事）；`list.added`（清单里刚写下）；`connections.top`、`connections.end`、`connections.one`（连接）；`connections.head`（连接页上某个人的名字旁边）；`people.one`（身边的某一个人）；`people.nearby`（身边的人）；`bonds.one`（共同的家）。首页另有 `home.grown`，记完一件事后用来换掉那句话，用法见 `home/HomeView.jsx`。
