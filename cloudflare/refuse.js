// 不接受的請求：status 是 HTTP 狀態，code 讓後台換成看得懂的說明（admin/account.js 的 deskError），more 一起傳回去。
export class Refuse extends Error {
  constructor(status, code, more) { super(code); this.status = status; this.code = code; this.more = more; }
}
