-- LifeList × StopWatch 本地数据库。由 db.init_db 在一个事务里执行。
-- 改动表结构时同步递增 db.SCHEMA_VERSION。
-- AUTOINCREMENT：删除后的 id 不复用，旧链接不会指向另一条内容。

CREATE TABLE IF NOT EXISTS users (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    display_name TEXT NOT NULL,
    city         TEXT NOT NULL,
    bio          TEXT NOT NULL,
    avatar_hue   INTEGER NOT NULL,
    is_me        INTEGER NOT NULL DEFAULT 0 CHECK (is_me IN (0, 1)),
    is_fictional INTEGER NOT NULL DEFAULT 1 CHECK (is_fictional IN (0, 1))
) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS users_one_me ON users (is_me) WHERE is_me = 1;

CREATE TABLE IF NOT EXISTS items (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id      INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    -- trim 默认只去半角空格，这里连同制表、换行和全角空格一起算空白。
    title        TEXT NOT NULL CHECK (trim(title, char(9, 10, 13, 32, 160, 12288)) <> ''),
    note         TEXT NOT NULL DEFAULT '',
    status       TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'done')),
    regret_level INTEGER NOT NULL DEFAULT 0 CHECK (regret_level BETWEEN 0 AND 3),
    target_year  INTEGER NOT NULL,
    activity_key TEXT,
    -- 用 IS 比较：无效日期会让 date() 返回 NULL，用 = 则 CHECK 会放行。
    completed_on TEXT CHECK (completed_on IS date(completed_on)),
    created_at   TEXT NOT NULL,
    CHECK ((status = 'done') = (completed_on IS NOT NULL))
) STRICT;
CREATE INDEX IF NOT EXISTS items_by_user ON items (user_id, target_year, status);

CREATE TABLE IF NOT EXISTS explorations (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id         INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    item_id         INTEGER NOT NULL REFERENCES items (id) ON DELETE CASCADE,
    status          TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'confirmed', 'abandoned')),
    step            INTEGER NOT NULL DEFAULT 1 CHECK (step BETWEEN 1 AND 4),
    candidates_json TEXT NOT NULL DEFAULT '[]'
                    CHECK (json_valid(candidates_json) AND json_type(candidates_json) = 'array'),
    confirmed_need  TEXT,
    statement       TEXT NOT NULL DEFAULT '',
    support_flag    INTEGER NOT NULL DEFAULT 0 CHECK (support_flag IN (0, 1)),
    created_at      TEXT NOT NULL,
    updated_at      TEXT NOT NULL,
    CHECK ((status = 'confirmed') = (confirmed_need IS NOT NULL))
) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS explorations_one_active ON explorations (item_id) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS explorations_by_item ON explorations (item_id);
CREATE INDEX IF NOT EXISTS explorations_by_user ON explorations (user_id, status);

CREATE TABLE IF NOT EXISTS exploration_answers (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    exploration_id INTEGER NOT NULL REFERENCES explorations (id) ON DELETE CASCADE,
    step           INTEGER NOT NULL CHECK (step BETWEEN 1 AND 3),
    question       TEXT NOT NULL,
    answer         TEXT NOT NULL,
    created_at     TEXT NOT NULL,
    UNIQUE (exploration_id, step)
) STRICT;

CREATE TABLE IF NOT EXISTS match_profiles (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id        INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    exploration_id INTEGER REFERENCES explorations (id) ON DELETE CASCADE,
    activity_key   TEXT NOT NULL,
    need_key       TEXT NOT NULL,
    share_note     TEXT NOT NULL DEFAULT '',
    active         INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
    created_at     TEXT NOT NULL,
    UNIQUE (user_id, activity_key, need_key)
) STRICT;
CREATE INDEX IF NOT EXISTS match_profiles_lookup ON match_profiles (activity_key, need_key) WHERE active = 1;
CREATE INDEX IF NOT EXISTS match_profiles_by_exploration ON match_profiles (exploration_id);

CREATE TABLE IF NOT EXISTS connections (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    requester_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    target_id    INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    activity_key TEXT NOT NULL,
    need_key     TEXT NOT NULL,
    status       TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'closed')),
    message      TEXT NOT NULL DEFAULT '',
    created_at   TEXT NOT NULL,
    updated_at   TEXT NOT NULL,
    CHECK (requester_id <> target_id)
) STRICT;
-- 按「较小 id, 较大 id」建唯一索引，A→B 与 B→A 视为同一对人。
CREATE UNIQUE INDEX IF NOT EXISTS connections_one_live_pair
    ON connections (min(requester_id, target_id), max(requester_id, target_id))
    WHERE status IN ('pending', 'accepted');
CREATE INDEX IF NOT EXISTS connections_by_requester ON connections (requester_id);
CREATE INDEX IF NOT EXISTS connections_by_target ON connections (target_id);

CREATE TABLE IF NOT EXISTS messages (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    connection_id INTEGER NOT NULL REFERENCES connections (id) ON DELETE CASCADE,
    sender_id     INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    body          TEXT NOT NULL CHECK (trim(body, char(9, 10, 13, 32, 160, 12288)) <> ''),
    simulated     INTEGER NOT NULL DEFAULT 0 CHECK (simulated IN (0, 1)),
    created_at    TEXT NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS messages_by_connection ON messages (connection_id);

CREATE TABLE IF NOT EXISTS deep_links (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    connection_id INTEGER NOT NULL REFERENCES connections (id) ON DELETE CASCADE,
    status        TEXT NOT NULL DEFAULT 'invited' CHECK (status IN ('invited', 'active', 'declined', 'ended')),
    layer         INTEGER NOT NULL DEFAULT 1 CHECK (layer BETWEEN 1 AND 4),
    first_step    TEXT NOT NULL DEFAULT '',
    created_at    TEXT NOT NULL,
    updated_at    TEXT NOT NULL
) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS deep_links_one_live ON deep_links (connection_id) WHERE status IN ('invited', 'active');
CREATE INDEX IF NOT EXISTS deep_links_by_connection ON deep_links (connection_id);

CREATE TABLE IF NOT EXISTS deep_link_answers (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    deep_link_id INTEGER NOT NULL REFERENCES deep_links (id) ON DELETE CASCADE,
    user_id      INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    layer        INTEGER NOT NULL CHECK (layer BETWEEN 1 AND 3),
    answer       TEXT NOT NULL,
    simulated    INTEGER NOT NULL DEFAULT 0 CHECK (simulated IN (0, 1)),
    created_at   TEXT NOT NULL,
    UNIQUE (deep_link_id, user_id, layer)
) STRICT;

CREATE TABLE IF NOT EXISTS persona_consents (
    user_id             INTEGER PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    status              TEXT NOT NULL CHECK (status IN ('granted', 'revoked')),
    audience            TEXT NOT NULL CHECK (audience IN ('self', 'connections')),
    allowed_topics_json TEXT NOT NULL DEFAULT '[]'
                        CHECK (json_valid(allowed_topics_json) AND json_type(allowed_topics_json) = 'array'),
    tone_json           TEXT NOT NULL DEFAULT '{}'
                        CHECK (json_valid(tone_json) AND json_type(tone_json) = 'object'),
    granted_at          TEXT NOT NULL,
    revoked_at          TEXT,
    -- 撤回必须同时清除语气特征，漏清时直接写入失败。
    CHECK (status <> 'revoked' OR (tone_json = '{}' AND revoked_at IS NOT NULL))
) STRICT;

CREATE TABLE IF NOT EXISTS twin_messages (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id   INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    viewer_id  INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    role       TEXT NOT NULL CHECK (role IN ('user', 'twin')),
    body       TEXT NOT NULL,
    created_at TEXT NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS twin_messages_by_chat ON twin_messages (viewer_id, owner_id);

CREATE TABLE IF NOT EXISTS device_state (
    user_id        INTEGER PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    page           TEXT NOT NULL DEFAULT 'clock' CHECK (page IN ('clock', 'items', 'explore', 'match', 'twin')),
    cursor         INTEGER NOT NULL DEFAULT 0,
    shielded       INTEGER NOT NULL DEFAULT 1 CHECK (shielded IN (0, 1)),
    muted          INTEGER NOT NULL DEFAULT 0 CHECK (muted IN (0, 1)),
    exploration_id INTEGER REFERENCES explorations (id) ON DELETE SET NULL,
    updated_at     TEXT NOT NULL
) STRICT;

-- 只记事件类型和设备播报，不存语音原文。
CREATE TABLE IF NOT EXISTS device_events (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    kind       TEXT NOT NULL,
    spoken     TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS device_events_by_user ON device_events (user_id);

-- 每件事的照片和视频。文件本身在数据库旁边的 media/ 目录，文件名就是 id。
CREATE TABLE IF NOT EXISTS media (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    item_id    INTEGER NOT NULL REFERENCES items (id) ON DELETE CASCADE,
    mime       TEXT NOT NULL,
    caption    TEXT NOT NULL DEFAULT '',
    -- 不是本人拍的素材必须写明来源
    credit     TEXT NOT NULL DEFAULT '',
    source_url TEXT NOT NULL DEFAULT '' CHECK (source_url = '' OR source_url GLOB 'http://*' OR source_url GLOB 'https://*'),
    created_at TEXT NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS media_by_item ON media (item_id);

-- 后台深入读过的景象。标题改了就不再采用，等重新读过。
CREATE TABLE IF NOT EXISTS scene_readings (
    item_id    INTEGER PRIMARY KEY REFERENCES items (id) ON DELETE CASCADE,
    title      TEXT NOT NULL,
    scene_json TEXT NOT NULL CHECK (json_valid(scene_json)),
    created_at TEXT NOT NULL
) STRICT;

-- 现场输入名字加入的真人。只存令牌的摘要，令牌本身在各自的手机或浏览器里。
CREATE TABLE IF NOT EXISTS guests (
    user_id    INTEGER PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL
) STRICT;

-- 真人之间的深度链接是谁邀请的：只有另一方能回应。
CREATE TABLE IF NOT EXISTS deep_link_invites (
    deep_link_id INTEGER PRIMARY KEY REFERENCES deep_links (id) ON DELETE CASCADE,
    inviter_id   INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE
) STRICT;

-- 真人之间的长久关系：两个人在一起、一家人，或者朋友。只是认识的是 connections。
CREATE TABLE IF NOT EXISTS bonds (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    kind       TEXT NOT NULL CHECK (kind IN ('couple', 'family', 'friends')),
    name       TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
) STRICT;

CREATE TABLE IF NOT EXISTS bond_members (
    bond_id  INTEGER NOT NULL REFERENCES bonds (id) ON DELETE CASCADE,
    user_id  INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    state    TEXT NOT NULL CHECK (state IN ('invited', 'together', 'apart')),
    -- 只是自己不想看到，别人不受影响
    put_away INTEGER NOT NULL DEFAULT 0 CHECK (put_away IN (0, 1)),
    since    TEXT NOT NULL,
    PRIMARY KEY (bond_id, user_id)
) STRICT;
CREATE INDEX IF NOT EXISTS bond_members_by_user ON bond_members (user_id);

-- 在一起后清单默认互相看得到；这里是本人不想给看的事。
CREATE TABLE IF NOT EXISTS bond_hidden (
    bond_id  INTEGER NOT NULL REFERENCES bonds (id) ON DELETE CASCADE,
    item_id  INTEGER NOT NULL REFERENCES items (id) ON DELETE CASCADE,
    PRIMARY KEY (bond_id, item_id)
) STRICT;
CREATE INDEX IF NOT EXISTS bond_hidden_by_item ON bond_hidden (item_id);

-- 惊喜：只记下用哪两件事、什么样子，画面由算法按 seed 画。
CREATE TABLE IF NOT EXISTS surprises (
    id      INTEGER PRIMARY KEY AUTOINCREMENT,
    bond_id INTEGER NOT NULL REFERENCES bonds (id) ON DELETE CASCADE,
    made_by INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    form    TEXT NOT NULL,
    seed    INTEGER NOT NULL,
    one     INTEGER REFERENCES items (id) ON DELETE SET NULL,
    two     INTEGER REFERENCES items (id) ON DELETE SET NULL,
    made_at TEXT NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS surprises_by_bond ON surprises (bond_id);

CREATE TABLE IF NOT EXISTS surprise_openings (
    surprise_id INTEGER NOT NULL REFERENCES surprises (id) ON DELETE CASCADE,
    user_id     INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    PRIMARY KEY (surprise_id, user_id)
) STRICT;

-- 每人一个固定的编号，写在网址 ?id= 后面：在哪台设备上打开都是同一个人。要能再次显示，所以存原文。
CREATE TABLE IF NOT EXISTS personal_links (
    user_id INTEGER PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    code    TEXT NOT NULL UNIQUE
) STRICT;

-- 用上面的编号进来的设备，各有各的令牌。
CREATE TABLE IF NOT EXISTS passes (
    token_hash TEXT PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    created_at TEXT NOT NULL
) STRICT;

CREATE TRIGGER IF NOT EXISTS bonds_without_anyone AFTER DELETE ON bond_members
WHEN NOT EXISTS (SELECT 1 FROM bond_members WHERE bond_id = OLD.bond_id)
BEGIN
    DELETE FROM bonds WHERE id = OLD.bond_id;
END;
