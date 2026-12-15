#!/usr/bin/env node
/**
 * 由导航单一来源生成 app/admin/‌**\/page.tsx 薄壳。
 *
 * 用法：npm run gen:admin
 *
 * 设计取舍：
 *   - 页面组件本身仍是 `"use client"` 的旧 SPA 模块，这里只负责把 URL 段
 *     映射到组件，因此每页只有三行。
 *   - 路由表来自 src/lib/admin/sections.ts，新增后台页面只改这一处再跑脚本，
 *     避免手写 46 个目录时漏路径。
 *   - 生成物提交进仓库：这些文件极小且稳定，CI 不需要先跑脚本就能构建。
 */
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
// 登录后的页面放在 (panel) 路由组里：这一组有 Providers + 鉴权门 + 侧栏，
// 而 /admin/login 与 /admin/setup 是公开的，不能继承侧栏。
const appDir = join(root, "src", "app", "admin", "(panel)");

/** key -> 组件路径（相对 src/）。与旧 router.tsx 的 PAGE_COMPONENTS 一一对应。 */
const PAGE_COMPONENTS = {
  dashboard: "features/dashboard/DashboardPage",
  "content-pages": "features/content/ContentPagesPage",
  "content-books": "features/content/NovelBooksPage",
  "content-categories": "features/content/NovelCategoriesPage",
  "content-tags": "features/content/NovelTagsPage",
  "content-chapters": "features/content/NovelChaptersPage",
  "content-delete-review": "features/content/NovelDeleteReviewPage",
  "contract-templates": "features/contracts/ContractTemplatesPage",
  "contract-applications": "features/contracts/ContractApplicationsPage",
  "contract-grants": "features/contracts/ContractGrantsPage",
  "finance-royalty": "features/contracts/RoyaltyStatementsPage",
  "recommend-pools": "features/recommend/RecommendPoolsPage",
  "recommend-moderation": "features/recommend/ModerationConsolePage",
  "recommend-words": "features/recommend/ModerationWordsPage",
  "campaign-activity": "features/campaign/CampaignListPage",
  "campaign-leaderboards": "features/campaign/LeaderboardCenterPage",
  "users-list": "features/users/UsersListPage",
  "users-levels": "features/users/LevelBadgesPage",
  "users-identity": "features/users/IdentityListPage",
  "users-reports": "features/users/ReportListPage",
  "users-tickets": "features/users/TicketListPage",
  "users-broadcast": "features/users/BroadcastPage",
  "permissions-capabilities": "features/permissions/CapabilitiesPage",
  "permissions-roles": "features/permissions/RolesPage",
  "payment-vip": "features/payment/VipPage",
  "payment-withdrawals": "features/payment/WithdrawalListPage",
  "payment-orders": "features/payment/OrderListPage",
  "payment-coupons": "features/payment/CouponPage",
  "payment-charge-cards": "features/payment/ChargeCardPage",
  "payment-ledger": "features/payment/LedgerPage",
  "payment-commissions": "features/payment/CommissionListPage",
  "ops-logs": "features/ops/OpsLogsPage",
  "ops-performance": "features/ops/OpsPerformancePage",
  "ops-system-info": "features/ops/OpsSystemInfoPage",
  "ops-upgrade": "features/ops/UpgradePage",
};

const sectionsSrc = await readFile(join(root, "src", "lib", "admin", "sections.ts"), "utf8");

/**
 * 详情页：不进侧栏，但同样必须由脚本产出。
 *
 * 下面会 `rm -rf` 掉 (panel) 下所有目录再重建，手写的详情页会在下一次
 * `npm run gen:admin` 时被删掉，所以只能登记在这里。组件自己用
 * `useParams()` 取动态段，薄壳仍是无 props 的三行。
 */
const DETAIL_ROUTES = [
  { path: "content/novel/books/[id]", component: "features/content/NovelBookEditorPage" },
];

/**
 * 从源码里扫出每个页面对象 { key, route, schema }。
 *
 * 以 `route:` 为锚点、用花括号配对还原所属的对象字面量，再在对象内取
 * key 与 schema。不用定长窗口：schema 是嵌套对象，窗口会串到相邻记录
 * （第一版就是这样把 dashboard 的 schema 错配成了 global/common）。
 * 分组对象（NAV_GROUPS 的每一项）没有 route，因此天然被跳过。
 */
function parsePages(src) {
  const pages = [];
  const seen = new Set();
  const routeRe = /\broute:\s*"([^"]+)"/g;
  let m;
  while ((m = routeRe.exec(src))) {
    const route = m[1];
    if (seen.has(route)) continue;

    const objText = enclosingObject(src, m.index);
    if (!objText) continue;
    const keyMatch = /key:\s*"([^"]+)"/.exec(objText);
    if (!keyMatch) continue;

    const schemaMatch =
      /schema:\s*\{\s*domain:\s*"([^"]+)",\s*section:\s*"([^"]+)",\s*title:\s*"([^"]+)",\s*desc:\s*"([^"]*)"/.exec(
        objText,
      );

    seen.add(route);
    pages.push({
      key: keyMatch[1],
      route,
      schema: schemaMatch
        ? {
            domain: schemaMatch[1],
            section: schemaMatch[2],
            title: schemaMatch[3],
            desc: schemaMatch[4],
          }
        : null,
    });
  }
  return pages;
}

/** 从 pos 向前找到所属对象字面量的起点，再向后配对到终点，返回对象源码。 */
function enclosingObject(src, pos) {
  let depth = 0;
  let start = -1;
  for (let i = pos; i >= 0; i--) {
    if (src[i] === "}") depth++;
    else if (src[i] === "{") {
      if (depth === 0) {
        start = i;
        break;
      }
      depth--;
    }
  }
  if (start < 0) return null;

  depth = 0;
  for (let i = start; i < src.length; i++) {
    if (src[i] === "{") depth++;
    else if (src[i] === "}") {
      depth--;
      if (depth === 0) return src.slice(start, i + 1);
    }
  }
  return null;
}

const pages = parsePages(sectionsSrc);

// 只清掉分组目录：layout.tsx 与 page.tsx（/admin 重定向）是手写的。
for (const name of await readdir(appDir)) {
  if (name === "layout.tsx" || name === "page.tsx") continue;
  await rm(join(appDir, name), { recursive: true, force: true });
}

let written = 0;
for (const page of pages) {
  const dir = join(appDir, ...page.route.split("/").filter(Boolean));
  await mkdir(dir, { recursive: true });
  const file = join(dir, "page.tsx");

  if (page.schema) {
    const { domain, section, title, desc } = page.schema;
    await writeFile(
      file,
      `// 由 scripts/gen-admin-routes.mjs 生成，请勿手改。
import SchemaRoute from "@/features/settings/SchemaRoute";

export default function Page() {
  return (
    <SchemaRoute
      schema={{ domain: "${domain}", section: "${section}", title: "${title}", desc: "${desc}" }}
    />
  );
}
`,
      "utf8",
    );
  } else {
    const target = PAGE_COMPONENTS[page.key];
    if (!target) {
      console.warn(`跳过 ${page.key}：没有对应的页面组件`);
      continue;
    }
    await writeFile(
      file,
      `// 由 scripts/gen-admin-routes.mjs 生成，请勿手改。
import Page from "@/${target}";

export default function AdminPage() {
  return <Page />;
}
`,
      "utf8",
    );
  }
  written++;
}

for (const route of DETAIL_ROUTES) {
  const dir = join(appDir, ...route.path.split("/").filter(Boolean));
  await mkdir(dir, { recursive: true });
  await writeFile(
    join(dir, "page.tsx"),
    `// 由 scripts/gen-admin-routes.mjs 生成，请勿手改。
import Page from "@/${route.component}";

export default function AdminPage() {
  return <Page />;
}
`,
    "utf8",
  );
  written++;
}

console.log(`生成 ${written} 个后台路由页（共 ${pages.length} 条导航）`);
