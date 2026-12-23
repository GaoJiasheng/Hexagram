-- 书房书目带封面排法(2026-12-23):print = 观书的套色木刻(整图满版、书名在上),空 = 默认(图在上、书名在下)。
-- 只加一列。**先在远端 D1 执行本迁移,再发代码**(上传接口会写这一列;列不在会让上传报错)。
ALTER TABLE desk_shelf ADD COLUMN cover_style TEXT CHECK (cover_style IS NULL OR cover_style = 'print');
