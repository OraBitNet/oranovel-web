"use client";

import { useSyncExternalStore } from "react";

import { request } from "@/lib/api/client";
import { siteAuthApi, type LoginResult } from "@/lib/api/site";

/** 前台请求并把信封拆开；passkey 的绑定接口在 site.ts 之外，单独用一次。 */
async function siteRequestRaw<T>(path: string, options: Parameters<typeof request>[1] = {}): Promise<T> {
  const envelope = await request<T>(path, { ...options, site: true });
  return envelope.data;
}

/**
 * 浏览器的 WebAuthn 编解码。
 *
 * 服务端交回来的 `publicKey` 选项里，`challenge` 与 `user.id` 是 base64url
 * 字符串，而 `navigator.credentials.*` 只认 ArrayBuffer。返回时反过来，
 * 把 ArrayBuffer 编回 base64url 再交给服务端校验。
 *
 * 这两段转换没法省：JSON 传不了二进制，而 WebAuthn 的规范要求二进制。
 */

// 服务端返回的是 JSON 版选项：二进制字段是 base64url 字符串。
// 这里用「另起一份形状」而不是 extends，因为同一个字段在两边类型不同。
interface DescriptorJSON {
  id: string | ArrayBuffer;
  type: PublicKeyCredentialType;
  transports?: string[];
}

interface PublicKeyCredentialRequestOptionsJSON
  extends Omit<PublicKeyCredentialRequestOptions, "challenge" | "allowCredentials"> {
  challenge: string;
  allowCredentials?: DescriptorJSON[];
}

interface PublicKeyCredentialCreationOptionsJSON
  extends Omit<PublicKeyCredentialCreationOptions, "challenge" | "user" | "excludeCredentials"> {
  challenge: string;
  user: Omit<PublicKeyCredentialUserEntity, "id"> & { id: string };
  excludeCredentials?: DescriptorJSON[];
}

export function passkeySupported(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.PublicKeyCredential !== "undefined" &&
    typeof navigator.credentials !== "undefined"
  );
}

const noopSubscribe = () => () => {};

/**
 * 服务端与首帧恒为 false，挂载后才为真实值。
 *
 * 用 useSyncExternalStore 而不是 useEffect + setState：后者在 React 19 的
 * lint 里会被判为「在 effect 里同步 setState」，而且会多一次渲染。
 * 这个 hook 与 uiora 自己判断「是否水合完成」用的是同一套写法。
 */
export function usePasskeySupported(): boolean {
  return useSyncExternalStore(noopSubscribe, passkeySupported, () => false);
}

function b64urlToBuf(value: string): ArrayBuffer {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  const raw = atob(padded);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
  return bytes.buffer;
}

function bufToB64url(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function asBuffer(value: string | ArrayBuffer): ArrayBuffer {
  return typeof value === "string" ? b64urlToBuf(value) : value;
}

/** 把服务端的请求选项转成浏览器 API 认得的形状。 */
function decodeRequestOptions(
  options: PublicKeyCredentialRequestOptionsJSON,
): PublicKeyCredentialRequestOptions {
  if (typeof options.challenge !== "string" || options.challenge === "") {
    throw new Error("服务端返回的登录选项不完整（缺少 challenge），无法使用通行密钥登录。");
  }
  return {
    ...options,
    challenge: asBuffer(options.challenge),
    allowCredentials: options.allowCredentials?.map((c) => ({
      ...c,
      id: asBuffer(c.id),
      transports: c.transports as AuthenticatorTransport[] | undefined,
    })),
  };
}

function decodeCreationOptions(
  options: PublicKeyCredentialCreationOptionsJSON,
): PublicKeyCredentialCreationOptions {
  // user 是必填项：缺了说明服务端交回来的选项不对，此时拿 options.user.id
  // 会抛 "Cannot read properties of undefined (reading 'id')"，而那句话在
  // UI 上完全看不出原因。先在这里说清楚。
  if (!options.user || typeof options.user.id !== "string" || options.user.id === "") {
    throw new Error("服务端返回的注册选项不完整（缺少 user.id），无法创建通行密钥。");
  }
  // authenticatorSelection 原样透传，这里不再覆盖 residentKey。
  //
  // 「必须建 resident key」这条规则只在服务端写一次（passkey.go 的 webAuthn()，
  // 同时给 L2 的 residentKey 和 L1 的 requireResidentKey）。在客户端再抄一遍
  // 等于同一件事有两个真相来源：改一处漏一处时，iOS 会拿到一份「preferred」
  // 的选项，建出一把非 resident key 的钥匙，登录时弹不出来。
  return {
    ...options,
    challenge: asBuffer(options.challenge),
    user: { ...options.user, id: asBuffer(options.user.id) },
    excludeCredentials: options.excludeCredentials?.map((c) => ({
      ...c,
      id: asBuffer(c.id),
      transports: c.transports as AuthenticatorTransport[] | undefined,
    })),
  };
}

/**
 * 取出信封里的 WebAuthn 选项。
 *
 * 服务端交回来的是 `{ options: { publicKey: {...} } }`：真选项在 publicKey
 * 里面，外面那层只是 WebAuthn 的调用形状（protocol.CredentialCreation /
 * CredentialAssertion 的 `publicKey` 字段）。直接拿 options 当选项用会得到
 * 一个只有 publicKey 与 mediation 两个键的对象，读 options.user.id 就炸在
 * "Cannot read properties of undefined (reading 'id')"。
 */
function unwrapOptions<T>(options: unknown): T {
  const inner = (options as { publicKey?: T } | undefined)?.publicKey;
  if (!inner || typeof inner !== "object") {
    throw new Error("服务端没有返回可用的通行密钥选项，请稍后重试。");
  }
  return inner;
}

/** 把浏览器返回的凭据转成可 JSON 传输的形状。 */
function encodeAssertion(credential: PublicKeyCredential) {
  const response = credential.response as AuthenticatorAssertionResponse;
  return {
    id: credential.id,
    rawId: bufToB64url(credential.rawId),
    type: credential.type,
    authenticatorAttachment: credential.authenticatorAttachment,
    clientExtensionResults: credential.getClientExtensionResults(),
    response: {
      clientDataJSON: bufToB64url(response.clientDataJSON),
      authenticatorData: bufToB64url(response.authenticatorData),
      signature: bufToB64url(response.signature),
      // iOS 的 WebKit 有时把没有的 userHandle 给成空 ArrayBuffer 而不是
      // null：空 buffer 是 truthy，直接编码会得到空字符串，而服务端把空串
      // 当作「缺少 userHandle」拒绝整条 discoverable 登录。这里改成下发
      // undefined，让字段在 JSON 里消失，由服务端按凭据 id 反查账号。
      userHandle:
        response.userHandle && response.userHandle.byteLength > 0
          ? bufToB64url(response.userHandle)
          : undefined,
    },
  };
}

function encodeAttestation(credential: PublicKeyCredential) {
  const response = credential.response as AuthenticatorAttestationResponse;
  return {
    id: credential.id,
    rawId: bufToB64url(credential.rawId),
    type: credential.type,
    authenticatorAttachment: credential.authenticatorAttachment,
    clientExtensionResults: credential.getClientExtensionResults(),
    response: {
      clientDataJSON: bufToB64url(response.clientDataJSON),
      attestationObject: bufToB64url(response.attestationObject),
      transports: response.getTransports?.() ?? [],
    },
  };
}

/**
 * 用通行密钥登录。
 *
 * email 为空时走「无用户名」流程：浏览器自己弹出本机保存的钥匙，
 * 我们连账号都不需要知道。这是 passkey 相对密码最大的体验优势，
 * 因此主力路径就是它。
 */
export async function loginWithPasskey(email?: string): Promise<LoginResult> {
  if (!passkeySupported()) {
    throw new Error("这个浏览器不支持通行密钥。");
  }
  const begin = await siteAuthApi.passkeyLoginBegin(email);
  const publicKey = decodeRequestOptions(
    unwrapOptions<PublicKeyCredentialRequestOptionsJSON>(begin.options),
  );
  const credential = (await navigator.credentials.get({
    publicKey,
  })) as PublicKeyCredential | null;
  if (!credential) throw new Error("没有选择通行密钥。");
  // 开启两步验证的账号在这里拿到的是票据而不是会话，由调用方接着走验证码。
  return siteAuthApi.passkeyLoginFinish(
    begin.challenge_id,
    encodeAssertion(credential),
    email,
  );
}

/** 在已登录状态下绑定一把新的通行密钥。 */
export async function registerPasskey(label: string): Promise<void> {
  if (!passkeySupported()) {
    throw new Error("这个浏览器不支持通行密钥。");
  }
  const begin = await siteRequestRaw<{ challenge_id: string; options: unknown }>(
    "/user/me/passkey/register",
    { method: "POST", body: { label } },
  );
  const publicKey = decodeCreationOptions(
    unwrapOptions<PublicKeyCredentialCreationOptionsJSON>(begin.options),
  );
  const credential = (await navigator.credentials.create({
    publicKey,
  })) as PublicKeyCredential | null;
  if (!credential) throw new Error("没有完成通行密钥创建。");
  await siteRequestRaw("/user/me/passkey/register/finish", {
    method: "POST",
    body: { challenge_id: begin.challenge_id, label, credential: encodeAttestation(credential) },
  });
}
