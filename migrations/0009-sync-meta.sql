-- 云同步增量回传(2026-12-07,docs/sync-delta.md):user_data 加一列 sync_meta(可空 TEXT,JSON),
-- 记「服务端在什么时刻改过这一行 / 这一行里的哪几条」,供带 since 游标的客户端只取变动部分。
-- 只做加法:旧代码按列名读写,不碰这一列;已有的行留 NULL,新代码读到 NULL 按保守规则处理(见 server/sync-delta.js readMeta)。
-- 发版顺序:先在远端执行本迁移 → 再发网站(含 functions)→ 再发书桌。
-- 新代码在列不存在时会退回老查询、整表回传(不会报错),但那段时间增量不生效。
ALTER TABLE user_data ADD COLUMN sync_meta TEXT;
