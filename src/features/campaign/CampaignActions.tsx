"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";

import { Badge } from "@/components/uiora/badge/badge";
import { Button } from "@/components/uiora/button/button";
import { siteCampaignApi, type SiteCampaignNodeStatus } from "@/lib/api/site";
import { useAppToast } from "@/lib/toast/app-toast";

/**
 * 领取/签到成功后刷新活动详情。
 *
 * 详情页是 Server Component，数据不在 TanStack Query 缓存里：
 * 失效 `["campaign", code]` 让任何可能的客户端查询过期，`router.refresh()`
 * 则真正重新请求服务端组件，把最新的进度与节点状态带回页面。
 */
function useRefreshCampaign(code: string) {
  const queryClient = useQueryClient();
  const router = useRouter();
  return () => {
    void queryClient.invalidateQueries({ queryKey: ["campaign", code] });
    router.refresh();
  };
}

/**
 * 奖励节点的领取按钮。
 *
 * 只负责交互：状态判定交给后端返回的 `status`，成功后先本地置为「已领取」
 * 避免刷新窗口内的闪烁，再刷新页面同步权威状态。成功文案取后端 `message`，
 * 失败走统一的 `apiErrorMessage` 入口（`toast.apiError`）。
 */
export function ClaimButton({
  code,
  nodeKey,
  status,
}: {
  code: string;
  nodeKey: string;
  status: SiteCampaignNodeStatus;
}) {
  const toast = useAppToast();
  const refresh = useRefreshCampaign(code);
  const [claimed, setClaimed] = useState(status === "claimed");

  const claim = useMutation({
    mutationFn: () => siteCampaignApi.claim(code, nodeKey),
    onSuccess: (res) => {
      setClaimed(true);
      toast.success(res.message || "领取成功");
      refresh();
    },
    onError: (err) => toast.apiError(err),
  });

  if (claimed) {
    return (
      <Badge tone="success" size="sm">
        已领取
      </Badge>
    );
  }
  if (status === "grant_pending") {
    return (
      <Badge tone="warning" size="sm">
        发放中
      </Badge>
    );
  }
  if (status !== "claimable") {
    return (
      <Badge tone="neutral" size="sm">
        未达成
      </Badge>
    );
  }

  return (
    <Button size="sm" loading={claim.isPending} onClick={() => claim.mutate()}>
      领取
    </Button>
  );
}

/**
 * 每日签到按钮。
 *
 * 后端对同日重复签到幂等（`replayed=true`，不重复发奖），因此按钮不做过期
 * 判定，直接提交即可；成功后刷新页面同步签到日历与连签天数。
 */
export function CheckinButton({ code }: { code: string }) {
  const toast = useAppToast();
  const refresh = useRefreshCampaign(code);
  const [done, setDone] = useState(false);

  const checkin = useMutation({
    mutationFn: () => siteCampaignApi.checkin(code),
    onSuccess: (res) => {
      setDone(true);
      toast.success(res.message || "签到成功");
      refresh();
    },
    onError: (err) => toast.apiError(err),
  });

  return (
    <Button loading={checkin.isPending} onClick={() => checkin.mutate()}>
      {done ? "今日已签到" : "每日签到"}
    </Button>
  );
}
