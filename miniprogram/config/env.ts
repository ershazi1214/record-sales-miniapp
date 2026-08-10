// 临时真机联调地址：手机与开发电脑需处于同一局域网。
// 正式发布前必须替换为已配置到微信公众平台的 HTTPS request 合法域名。
const apiBaseURL = 'http://192.168.68.245:8080/api/v1'

export const env = {
  apiBaseURL,
  refreshIntervalMs: 60_000,
  enableDevelopmentLogin: /^http:\/\/(localhost|127\.0\.0\.1)(:|\/)/.test(apiBaseURL),
}
