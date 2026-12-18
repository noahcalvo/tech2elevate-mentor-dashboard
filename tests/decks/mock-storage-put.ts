export function mockStoragePut() {
  let markSent = () => {}
  const sent = new Promise<void>((resolve) => {
    markSent = resolve
  })
  const xhr = {
    upload: new EventTarget(),
    open: jest.fn(),
    send: jest.fn(markSent),
    setRequestHeader: jest.fn(),
    status: 0,
    timeout: 0,
    responseText: '',
    onload: () => {},
    ontimeout: () => {},
  }
  jest
    .spyOn(global, 'XMLHttpRequest')
    .mockImplementation(() => xhr as unknown as XMLHttpRequest)
  return {
    ...xhr,
    sent,
    get deadlineMs() {
      return xhr.timeout
    },
    expire() {
      xhr.ontimeout()
    },
    progress(loaded: number, total: number) {
      xhr.upload.dispatchEvent(
        new ProgressEvent('progress', {
          lengthComputable: true,
          loaded,
          total,
        }),
      )
    },
    finish(status: number, responseText = '') {
      xhr.status = status
      xhr.responseText = responseText
      xhr.onload()
    },
  }
}
