# 数据库设计 · DATABASE_DESIGN

- 文档状态：Design Baseline（概念设计定稿；T-06 与 R0 安全整改已实装，定型与取舍见 §9）
- 版本：v0.3
- 日期：2026-12-03
- 范围：儿童音乐馆 MVP 的关系模型；故事馆 / 诗词馆复用通用层
- 依据：[DATA_MODEL.md](DATA_MODEL.md)（跨馆通用层）、[MUSIC_LIBRARY_IMPLEMENTATION_PLAN.md §3](MUSIC_LIBRARY_IMPLEMENTATION_PLAN.md)（音乐领域层）、[MUSIC_LIBRARY_V1.md L164-L168](MUSIC_LIBRARY_V1.md)（作品与录音版本分离）

> 本文是**概念级设计**，不含最终 DDL。目标不是把现有 JSON 字段平移进表，而是让「一首作品多个录音版本、一首传统童谣多个地区/语言/歌词版本、多个贡献角色、多种谱面、来源证据、审美评审、权利与发布」都成为可长期扩展的一等实体。

---

## 1. 建模原则

1. **作品 ≠ 版本 ≠ 媒体 ≠ 播放入口**：`Work` 是抽象作品，`WorkVersion` 是文本/创作版本，`RecordingVersion` 是具体演唱录音，`MediaAsset` 是文件，`PlaybackResource` 是可用的访问入口 [MUSIC_LIBRARY_V1.md L166]。
2. **权利分对象**：作品著作权、歌词文本、乐谱、编曲、表演者权、录音制作者权分别判断 [MUSIC_LIBRARY_V1.md L168]。
3. **来源不等于权利证明**：`SourceRecord` 记录证据，`RightsRecord` 记录许可，二者独立 [MUSIC_LIBRARY_IMPLEMENTATION_PLAN.md L124-L135]。
4. **状态五维独立**：`research_status` / `rights_status` / `quality_status` / `access_method` / `publication_status` 互不替代 [DATA_MODEL.md L68-L81]。
5. **ID 稳定**：所有业务主键使用 UUID 或不可变 `work_id` / `asset_id`，不依赖供应商 URL、文件路径或卷内序号 [MUSIC_LIBRARY_IMPLEMENTATION_PLAN.md L70、MEDIA_ASSET_DESIGN.md L125]。
6. **跨馆复用**：通用层（`works` / `contributions` / `tags` / `source_records` / `media_assets` / `editorial_reviews` / `rights_records`）三馆共享；音乐特有字段放领域表或 JSONB profile，不改通用表语义。

## 2. 实体关系

```text
Work ──< WorkTitle/Alias
  ├──< Contribution >── Person
  ├──< WorkVersion ──< ScoreEdition >── MediaAsset
  ├──< RecordingVersion ──< MediaAsset
  │        └──< PlaybackResource
  ├──< SourceRecord        (支持任意实体的某一项事实)
  ├──< RightsRecord        (按对象类型 + 对象 ID)
  ├──< EditorialReview     (按作品或具体版本)
  └──< CollectionMembership >── Collection

ExternalIdentifier ──> Work           (三套历史 ID 映射)
MediaAsset ──< StorageLocation        (local / COS / BOS，供应商中立)
```

## 3. 十类核心实体

### 3.1 Work（音乐作品）

| 项 | 设计 |
|---|---|
| 主键 | `work_id` UUID（对外另发不可变 `slug`） |
| 唯一性 | `UNIQUE(slug)`；`UNIQUE(canonical_title, work_type, language, region)` 仅作**候选去重提示**，不强制唯一（同名异文合法） |
| 关键字段 | `canonical_title`、`work_type`、`pillar`、`language`(BCP47)、`region`、`culture`、`created_at_range`、`first_published_at`、`summary`、`historical_context` |
| 状态 | `research_status`、`quality_status`、`publication_status`、`catalog_status` |
| 校验 | `work_type` 枚举；`pillar` 允许 `pending`；年代范围 `start <= end`；`publication_status=published` 时必须有通过的权利与评审记录 |
| 扩展 | 音乐特有字段放 `music_work_profile` 或 `metadata JSONB`，避免为故事/诗词加空列 |

### 3.2 Contribution（贡献关系）

| 项 | 设计 |
|---|---|
| 主键 | `contribution_id` |
| 外键 | `work_id`、`person_id` |
| 唯一性 | `UNIQUE(work_id, person_id, role, version_id NULL)`（同一人多角色合法，同一角色重复登记禁止） |
| 角色 | lyricist / composer / translator / adapter / arranger / collector / editor / performer / conductor / ensemble |
| 校验 | `role` 枚举；`confidence`（high/medium/low）与 `source_record_id`；未知作者留空并标「待考」，**不猜测补齐** |

配套 `Person`（`person_id`、`canonical_name`、`aliases`、`life_years`、`region`），支持同名人物消歧。

### 3.3 WorkVersion（作品文本 / 创作版本）

| 项 | 设计 |
|---|---|
| 主键 | `work_version_id` |
| 外键 | `work_id`、可选 `parent_version_id`（自引用，表达改编/校订链） |
| 唯一性 | `UNIQUE(work_id, version_label, language)` |
| 字段 | `version_label`、`version_type`（original / translation / adaptation / regional / editorial）、`language`、`region`、`lyrics_text`、`lyrics_status`（verified / no_lyric_applicable / pending）、`lyrics_source_id`、`notes` |
| 校验 | `lyrics_text` 非空时必须关联 `SourceRecord` 且记录逐行照录依据；`lyrics_status=no_lyric_applicable` 时必须有 `verdict_note`，**不得回填推测歌词** |
| 扩展 | 支持一首传统童谣多个地区、方言、语言与歌词版本并存 |

> 设计依据：歌词权利属于具体文本版本，不应只挂在 Work 上 [MUSIC_LIBRARY_IMPLEMENTATION_PLAN.md L97]。现有 47 条世界经典资料卡中 12 条已核验为「本条不适用单曲歌词」，需以 `lyrics_status=no_lyric_applicable` 表达，而不是留空待采集。

### 3.4 RecordingVersion（录音版本）

| 项 | 设计 |
|---|---|
| 主键 | `recording_version_id` |
| 外键 | `work_id`、可选 `work_version_id` |
| 唯一性 | `UNIQUE(work_id, performer_text, recording_year, label, version_label)`（业务唯一，允许 NULL 组合差异） |
| 字段 | 表演者 / 合唱团、录音与发行年份、专辑、厂牌、目录号、编曲者、配器、演唱形式、`version_note`（历史原唱 / 童声合唱 / 现代翻唱 / 纯音乐 / 动画版）、`source_record_id`、`primary_asset_id` |
| 校验 | 现代改编版不得标为历史首版；`primary_asset_id` 指向的 `MediaAsset` 必须存在且 `asset_role=recording` |
| 说明 | 作品相同不代表录音版本相同 [MUSIC_LIBRARY_IMPLEMENTATION_PLAN.md L111] |

### 3.5 ScoreEdition（乐谱版本）

| 项 | 设计 |
|---|---|
| 主键 | `score_edition_id` |
| 外键 | `work_id`、可选 `work_version_id` |
| 唯一性 | `UNIQUE(work_id, publisher, book_title, edition, page_start, score_type)` |
| 字段 | `score_type`（简谱 / 五线谱 / 钢琴伴奏谱 / 合唱谱 / MusicXML）、调性、拍号、声部、谱面完整性、出版社、ISBN、版次、页码、编配者、`source_record_id`、`rights_record_id` |
| 派生关系 | `MusicXML` 为可编辑源，`SVG` 为渲染结果；`MediaAsset` 记录 `derived_from_asset_id`，**不得把 SVG 当作唯一原始谱面** [MUSIC_LIBRARY_IMPLEMENTATION_PLAN.md L122] |
| 校验 | 无可考证旋律依据时禁止生成谱面；`rights_status` 必须逐版本登记 |

### 3.6 SourceRecord（来源与证据）

| 项 | 设计 |
|---|---|
| 主键 | `source_record_id` |
| 多态关联 | `supports_entity_type` + `supports_entity_id`（不使用跨表外键，改由应用层校验存在性） |
| 字段 | `source_type`、`platform`、`publisher`、`source_title`、`source_url`、`published_at`、`accessed_at`、`evidence_scope`（身份 / 作者 / 年代 / 版本 / 录音 / 谱面 / 权利）、`evidence_note`、`confidence`、`verification_status` |
| 唯一性 | `UNIQUE(source_url, supports_entity_type, supports_entity_id, evidence_scope)` |
| 校验 | URL 不是权利证明；`verification_status=checked` 必须记录 `checked_by` / `checked_at` |

### 3.7 MediaAsset（媒体资源）

| 项 | 设计 |
|---|---|
| 主键 | `asset_id`（不依赖供应商） |
| 关联 | `work_id` / `version_id` 可空以支持通用素材；`rights_record_id` |
| 字段 | `asset_role`、`media_type`、`mime_type`、`file_extension`、`file_size_bytes`、`duration_ms`、`width/height`、`checksum_sha256`、`publication_status`；R0 新增 `deleted_at`、`purge_after`、`purge_attempts`、`last_purge_error` 支持可恢复删除 [MEDIA_ASSET_DESIGN.md](MEDIA_ASSET_DESIGN.md) |
| 唯一性 | `UNIQUE(checksum_sha256, file_size_bytes)` 用于重复检测（不作硬拒绝，需人工确认） |
| 校验 | `publication_status=published` 必须有 `rights_status=verified` 的 `RightsRecord`；`checksum` 与存储实测不一致时禁用播放 |

### 3.8 StorageLocation / StorageProvider

| 项 | 设计 |
|---|---|
| 主键 | `storage_location_id`；外键 `asset_id` |
| 字段 | `provider`（local / tencent_cos / baidu_bos / s3_compatible）、`region`、`bucket`、`object_key`、`storage_class`、`is_primary`、`replica_status`、`verified_at` [MEDIA_ASSET_DESIGN.md L135-L143] |
| 接口 | `put / get / stat / delete / range`；业务层只见 `asset_id`，不保存供应商专属永久 URL [MEDIA_ASSET_DESIGN.md L18] |
| 阶段 | 本阶段只实现 `local`，不采购云资源 |

### 3.9 PlaybackResource（播放资源）

| 项 | 设计 |
|---|---|
| 主键 | `resource_id`；外键 `asset_id` 或 `recording_version_id` |
| 字段 | `resource_type`（external_link / official_preview / hosted_asset / official_embed）、`provider`、`provider_resource_id`、`external_url`、`access_policy`、`review_status`、`last_verified_at`、`embed_allowed`、`embed_enabled` [MEDIA_ASSET_DESIGN.md L145-L152；MUSIC_LIBRARY_DESIGN.md L85-L101] |
| 唯一性 | `UNIQUE(provider, provider_resource_id, resource_type)` |
| 校验 | `embed_enabled` 默认 `false`；临时签名 URL 不得作为永久资源地址；官方预览不持久化、不缓存 |

### 3.10 RightsRecord / EditorialReview

| 实体 | 主键 | 关键字段 | 唯一性 / 校验 |
|---|---|---|---|
| `RightsRecord` | `rights_record_id` | `subject_type` + `subject_id`（作品/版本/媒体）、`rights_holder`、`license_name/url`、`territory`、`permitted_uses`、`attribution_requirement`、`valid_from/until`、`evidence_url`、`reviewer/reviewed_at`、`rights_status` | 同一对象可有多条（不同地域/用途）；`permitted_uses` 不得包含未列明的再分发；过期自动失效 [DATA_MODEL.md L94-L103] |
| `EditorialReview` | `review_id` | `subject_type` + `subject_id`、评审维度分数（旋律美感/歌词文学性/儿童视角/编曲/演唱/耐听性/适龄性）、`reviewed_recording_version_id`、`conclusion`（核心收藏/文化收藏/扩展收藏/历史参考/暂不推荐）、`reviewer`、`reviewed_at` | 必须针对**具体录音版本** [CLASSIC_SONGS_CATALOG.md L201]；AI 只给建议，不自动判定权利或发布 [PROJECT_PRINCIPLES.md L98] |

### 3.11 支撑表

| 表 | 用途 |
|---|---|
| `ExternalIdentifier` | 三套历史 ID（`V1-xxx` / `CN-xxx` / `EN-xxx`）→ 稳定 `work_id` 映射；`UNIQUE(namespace, identifier)` |
| `Collection` / `CollectionMembership` | 专题、主题集合、年龄与场景导航 |
| `Tag` / `WorkTag` | 统一标签，跨馆复用 |
| `WorkRelation` | 作品关系（同曲异文、改编自、收录于专辑） |
| `ImportBatch` / `AuditLog` | 迁移批次与操作审计，支持按批次回滚 |

## 4. 状态流转

```text
research_status:  discovered → researching → reviewed → rejected
rights_status:    unknown → pending → verified / restricted → revoked
quality_status:   unreviewed → suitable / needs_context / unsuitable
publication_status: draft → pending_review → approved → published → withdrawn
access_method:    none → source_link / official_embed / licensed_media / own_original
```

**发布门禁**（应用层 + 数据库约束双重）：`publication_status → published` 要求

1. 作品 `quality_status=suitable`；
2. 所有待公开对象至少有一条 `rights_status=verified` 的完整 `RightsRecord`，同时匹配发布用途、地区与有效期，不得折叠成 `rights_verified` 布尔值；
3. 对应 `PlaybackResource.review_status=approved`，启用嵌入时另需 `embed_allowed=true`；
4. 存在有约束力的 `EditorialReview` 且 `conclusion` 非「暂不推荐」；AI 建议不算绑定评审；
5. 全部变更写入 `AuditLog`。

授权日期统一按 **UTC 自然日**评估，`valid_from` 与 `valid_until` 都是包含式边界。纯发布门禁和媒体公开访问门禁必须显式接收 `evaluation_date`，缺失时失败关闭，不读取服务器本地日期。`PublicationService` 可从带时区的 datetime clock 推导 UTC 日期；naive datetime 拒绝，发布审计记录 `evaluation_date` 与 `evaluation_date_timezone=UTC`。

版权待确认的正文或媒体不得被公开接口返回 [DATA_MODEL.md L114]。研究状态推进**不要求**权利状态推进；权利未知不阻止研究登记。

## 5. 数据校验规则汇总

| 层次 | 规则 |
|---|---|
| 数据库 | 非空、枚举 CHECK、外键、唯一约束、年代范围、`embed_enabled` 默认 false、checksum 唯一提示 |
| 应用层 | 未知作者不得猜测补齐；无证旋律不得生成谱面；`no_lyric_applicable` 不得回填歌词；官方预览 URL 不持久化；未授权媒体不返回公开 URL |
| 导入 | 每条记录带 `import_batch_id`；导入前后对比数量、关联、孤儿、重复标题、权利分布；按批次可回滚 |
| 媒体 | 上传时计算 SHA-256 / 大小 / mime / 时长；与 `StorageLocation` 实测比对，不一致禁用 |
| 审计 | 权利状态、发布状态、评审结论的每次变更记录操作者、时间、前后值 |

## 6. 长期扩展能力自检

| 场景 | 是否支持 | 落点 |
|---|---|---|
| 500 首研究目录 | 支持 | `Work` + `ExternalIdentifier` + `SourceRecord`，`catalog_status=bibliography_candidate` |
| 一首作品多个录音版本 | 支持 | `RecordingVersion` 一对多 |
| 传统童谣多地区 / 语言 / 歌词版本 | 支持 | `WorkVersion(version_type=regional)` + 自引用父版本 |
| 创作者 / 演唱者 / 编曲者 | 支持 | `Contribution` 角色关联 + `RecordingVersion` 表演者字段 |
| 音频 / 简谱 / 五线谱 | 支持 | `ScoreEdition` + `MediaAsset` 派生关系 |
| 来源证据与历史背景 | 支持 | `SourceRecord(evidence_scope)` + `Work.historical_context` |
| 审美评审 | 支持 | `EditorialReview` 绑定具体录音版本 |
| 权利审核与公开发布 | 支持 | `RightsRecord` 分对象 + 发布门禁 |
| 故事馆 / 诗词馆复用 | 支持 | 通用层共享，独立领域表扩展 |

## 7. 与现有 JSON 的映射（详见 DATA_MIGRATION_PLAN.md）

| 源 | 目标 |
|---|---|
| `specialties.json` 105 条 | `Work` + `CollectionMembership` + `ExternalIdentifier` |
| `china-materials.json` / `world-materials.json` 55 / 47 | `WorkVersion` + `SourceRecord` + 封面 `MediaAsset` |
| `samples.json` 58 / 63 / 62 | `RecordingVersion` + `MediaAsset` + `PlaybackResource` |
| `official-recordings.json` 5 | `PlaybackResource(official_preview)` |
| `public-recording-collection.json` 27 | `MediaAsset` 候选（研究层） |
| `CHINESE_CHILDRENS_SONGS_500_CATALOG.md` 219 | 中间层 → `Work` + `SourceRecord` |
| MusicXML / SVG | `ScoreEdition` + `MediaAsset(derived_from_asset_id)` |

## 8. 待确认

- PostgreSQL 具体主版本（建议 16，VM 已有 `pgvector:pg16` 镜像）、UUID 生成策略、JSONB 与独立 profile 表的取舍。
- 迁移工具（建议 Alembic）与全量/增量导入的批次策略。
- 搜索方案：MVP 用 PostgreSQL 全文检索，不提前引入独立搜索引擎 [ARCHITECTURE.md L19]。


---

## 9. T-06 实装与定型（2026-11-19 补充）

§1–§8 是概念设计，本节只记录**实装时的定型与取舍**，不回改上面的设计判断。

### 9.1 §8 待确认项的定型

| 待确认项 | 定型结果 | 理由 |
| --- | --- | --- |
| PostgreSQL 主版本 | **16**（VM 已有 `pgvector/pgvector:pg16`） | 与 T-04 环境一致，无需新增镜像 |
| UUID 生成策略 | `UUID` 列 + Python 侧 `uuid.uuid4()` 默认值 | 离线可构造、测试不依赖 `pgcrypto` / 服务端默认值 |
| JSONB vs 独立 profile 表 | 各实体 `metadata JSONB`，**不建** `music_work_profile` 空表 | 符合 §1.6「不为故事/诗词加空列」，领域扩展字段按需演进 |
| 枚举实现 | `VARCHAR + CHECK`，值集由 `app/domain/status.py` 与 `app/models/enums.py` 单一来源生成 | 与 T-05 五维契约逐值对齐；downgrade 对称、加值不需类型迁移 |
| 迁移工具 | Alembic 1.15.2；`alembic.ini` 在仓库根、`script_location = migrations`；连接串只读 `DATABASE_URL` | 单一入口，凭证不入配置文件 |
| 搜索方案 | **本阶段不引入**；MVP 全文检索留待 T-09+ | 符合 §8 建议，避免提前引入独立搜索引擎 |

### 9.2 实装范围

`app/models/` 落地 **20 张表**：§3 的 10 类核心实体（其中 `StorageLocation` 单列）+ `Person`、`ExternalIdentifier`、`Collection` / `CollectionMembership`、`Tag` / `WorkTag`、`WorkRelation`、`ImportBatch`、`AuditLog`。命名严格按 [DATA_MODEL.md §11](DATA_MODEL.md) 映射，不建双份通用层。实测 **53 个 CHECK、35 个外键、13 个唯一约束、10 个索引**，迁移版本号 `8d6b729f5152`。

### 9.3 与设计原文的三处有意取舍

1. **checksum 重复检测**：§3.7 同时写了 `UNIQUE(checksum_sha256, file_size_bytes)` 与「不作硬拒绝，需人工确认」。实装为普通索引 `ix_media_assets_checksum`，把判断留给人，避免数据库直接拒收待人工确认的重复资产。
2. **多态关联不加跨表 FK**：`SourceRecord` / `RightsRecord` / `EditorialReview` 的 `subject_*` 保持无 FK（应用层校验存在性）；`media_assets.recording_version_id` / `score_edition_id` 也不带 FK，避免与 `recording_versions.primary_asset_id` 形成外键环导致迁移无法排序。
3. **NULL 参与唯一约束**：PG15+ `NULLS NOT DISTINCT` 用于贡献关系、版本业务键等含可空列的唯一约束；`StorageLocation` 每个资产至多一个 primary 用部分唯一索引 `WHERE is_primary` 实现。

### 9.4 发布门禁的分层

§4 五条门禁的数据库可判定部分落成 CHECK（`published → quality_status=suitable`、媒体发布需 checksum + verified、embed 需许可、官方预览 URL 不得持久化）；**跨对象**部分在 `app/domain/publication_gate.py` 实现，包括完整权利记录的状态、用途、地区和 UTC 自然日有效期、播放资源审批、绑定评审与审计留痕。`app/domain/publishing.py` 的 `PublicationService.publish_work()` 已接入完整门禁，成功时在同一事务更新发布状态并写入评估日期；失败不发布。`app/media/rights_gate.py` 复用同一权利函数，公开 URL 决策同样要求显式 UTC 评估日期。研究状态不在门禁输入中：权利未知不阻止研究登记。

### 9.5 实机验证（2026-11-19）

| 项 | 结果 |
| --- | --- |
| 迁移往返 | 隔离空库 `upgrade head → compare_metadata` **0 差异** `→ downgrade base`（只剩 `alembic_version`）`→ upgrade head`，`current = 8d6b729f5152 (head)` |
| 约束 | 13 项违规（重复 slug、非法枚举、越级发布、`no_lyric_applicable` 缺结论、歌词缺来源、重复外部 ID、NULLS NOT DISTINCT、embed 越权、预览 URL 持久化、双 primary、自关系、悬空外键等）全部按预期拒绝 |
| 样例图 | 2 作品 / 2 文本版本 / 3 来源 / 4 贡献角色 / 录音 / 谱面 / 媒体 / 播放 / 评审 / 权利，写入与关联断言通过 |
| 测试 | VM 57 个 pytest 全绿 |
| cl-dev | 21 张表（20 业务 + `alembic_version`），**所有业务表 0 行**；`/healthz` 双探测 reachable、`/readyz` 200；容器 healthy、端口仅回环 |
| 备份 | `pg_dump` + SHA-256 sidecar 通过，`pg_restore -l` 列出 42 个 TABLE 条目 |

### 9.6 明确未做

只建表，**不导入任何真实曲目、录音、乐谱、来源或权利结论**；合成结构验证样本全部写在隔离临时库并随库删除；cl-dev 业务表保持为空。`web` / 媒体存储适配器 / 内容导入 / 发布审核流仍属 T-07 及以后。

### 9.7 R0 删除生命周期迁移（2026-11-29）

迁移 `b7f2a9c4d601` 以 `8d6b729f5152` 为父版本，仅新增 4 个删除生命周期字段、2 个 CHECK 和 1 个部分索引，不改写既有媒体行、`object_key` 或存储字节。部署顺序为先迁移数据库，再启动读取这些字段的新应用；回滚由 downgrade 逆序删除索引、约束和字段。物理清理前的引用与独立备份检查由应用服务执行，不新增数据库字段。

2026-12-03 在 171 的隔离 PostgreSQL 16 临时容器中，对提交 `b6d1aee` 完成 `upgrade head → downgrade base → upgrade head`：最终版本为 `b7f2a9c4d601`，上述字段、CHECK 与 `ix_media_assets_purge_due` 部分索引均真实存在，Alembic `check` 无模型差异。临时容器与卷已清理，未连接或迁移 `cl-dev` 等既有数据库。
