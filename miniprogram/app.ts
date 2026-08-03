App<IAppOption>({
  globalData: {
    user: null,
    accessToken: '',
  },
  onLaunch() {
    const accessToken = wx.getStorageSync<string>('record-sales-access-token')
    if (accessToken) {
      this.globalData.accessToken = accessToken
    }
  },
})
