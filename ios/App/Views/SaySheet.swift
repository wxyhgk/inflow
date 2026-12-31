import SwiftUI

/// 听到的，或自己写的：看一眼，改一改，再决定记下来还是聊聊。
struct SaySheet: View {
    let life: Life
    let theme: any Theme
    let saying: Life.Saying
    @State private var text: String
    @State private var talk: Talk?
    @FocusState private var focused: Bool

    init(life: Life, theme: any Theme, saying: Life.Saying) {
        self.life = life
        self.theme = theme
        self.saying = saying
        _text = State(initialValue: saying.text)
    }

    private var ready: String { text.trimmingCharacters(in: .whitespacesAndNewlines) }

    var body: some View {
        Group {
            if let talk {
                TalkView(life: life, theme: theme, talk: talk)
            } else if life.link == .offline {
                // 离线时没有人能替这句话把关，所以只演示虚构句子
                Text("现在没连上服务，写下的事存不下来。先按住光球看看虚构的例子。")
                    .foregroundStyle(theme.quiet)
                    .padding(24)
                    .frame(maxHeight: .infinity, alignment: .top)
            } else {
                ScrollView { form.padding(24) }.scrollBounceBehavior(.basedOnSize)
            }
        }
        .foregroundStyle(theme.ink)
        .presentationDetents(talk == nil ? [.height(410)] : [.large])
        .presentationBackground(theme.card)
    }

    private var form: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text(saying.heard ? "听到的是这样，不对的可以改" : "写下来").font(.headline)
            TextField("做过的，或者想做还没做的", text: $text, axis: .vertical)
                .lineLimit(2 ... 5)
                .focused($focused)
                .padding(16)
                .background(.white.opacity(0.1), in: .rect(cornerRadius: 18))
                .onAppear { focused = !saying.heard }
            if saying.heard {
                Text((saying.tone.map { "听起来\($0)。" } ?? "") + "录音没有保存。")
                    .font(.footnote).foregroundStyle(theme.quiet)
            }
            HStack(spacing: 10) {
                KeepButtons(life: life, theme: theme, text: ready)
            }
            Text(ready.unicodeScalars.count > 80 ? "最多记 80 个字，可以删短一点。" : life.stage.form.choice)
                .font(.footnote).foregroundStyle(theme.quiet)
            Button {
                let next = Talk(api: life.api)
                next.draft = ready
                talk = next
            } label: {
                VStack(alignment: .leading, spacing: 4) {
                    Text("不记，只想聊聊").underline()
                    Text("和 AI 说几句。它在现场这台 Mac 上运行，不是真人，对话不保存。")
                        .font(.footnote).foregroundStyle(theme.quiet).multilineTextAlignment(.leading)
                }
                .frame(minHeight: 44)
                .contentShape(.rect)
            }
            .buttonStyle(.plain)
            .disabled(ready.isEmpty || ready.unicodeScalars.count > 1000)
        }
    }
}

/// 做到了，还是还没做：两个一样大，点了就记下
private struct KeepButtons: View {
    let life: Life
    let theme: any Theme
    let text: String

    var body: some View {
        Group {
            Button("做到了") { keep(true) }
            Button("还没做") { keep(false) }
        }
        .buttonStyle(Pill(theme: theme, main: false))
        .disabled(text.isEmpty || text.unicodeScalars.count > 80)
    }

    private func keep(_ done: Bool) {
        life.saying = nil
        life.keep(text, done: done)
    }
}

/// 聊几句就停，不留人。
private struct TalkView: View {
    let life: Life
    let theme: any Theme
    @Bindable var talk: Talk
    @State private var sending: Task<Void, Never>?

    private var first: String? { talk.turns.first?.content }

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(alignment: .firstTextBaseline) {
                Text(talk.support ? "" : "AI，在现场这台 Mac 上运行，不是真人。对话不保存。")
                    .font(.footnote).foregroundStyle(theme.quiet)
                Spacer()
                Button("关上") { life.saying = nil }.frame(minHeight: 44).foregroundStyle(theme.accent)
            }
            ScrollView {
                VStack(spacing: 12) {
                    ForEach(talk.turns) { turn in
                        let mine = turn.role == "user", words = turn.content.isEmpty ? "在想…" : turn.content
                        Text(words)
                            .foregroundStyle(turn.content.isEmpty ? theme.quiet : theme.ink)
                            .padding(.horizontal, 16)
                            .padding(.vertical, 11)
                            .background(.white.opacity(mine ? 0.16 : 0.07), in: .rect(cornerRadius: 20))
                            .frame(maxWidth: .infinity, alignment: mine ? .trailing : .leading)
                            .accessibilityLabel((mine ? "我：" : talk.support ? "" : "AI：") + words)
                    }
                }
            }
            .defaultScrollAnchor(.bottom)
            if let problem = talk.problem {
                Text(problem).font(.footnote).foregroundStyle(theme.quiet)
                if talk.turns.isEmpty, !talk.draft.isEmpty, talk.draft.unicodeScalars.count <= 80 {
                    Text("也可以把这句记下来。").font(.footnote).foregroundStyle(theme.quiet)
                    HStack(spacing: 10) { KeepButtons(life: life, theme: theme, text: talk.draft) }
                }
            }
            if talk.support {
                EmptyView()
            } else if talk.ended {
                ending
            } else {
                HStack(spacing: 10) {
                    TextField("想说就说", text: $talk.draft, axis: .vertical)
                        .lineLimit(1 ... 4)
                        .padding(14)
                        .background(.white.opacity(0.1), in: .rect(cornerRadius: 18))
                    let empty = talk.waiting || talk.draft.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
                    Button(action: send) { Image(systemName: "arrow.up").font(.headline).frame(width: 48, height: 48) }
                        .foregroundStyle(theme.bark)
                        .background(theme.accent, in: .circle)
                        .opacity(empty ? 0.4 : 1)
                        .accessibilityLabel("说出去")
                        .disabled(empty)
                }
            }
        }
        .padding(20)
        .onAppear { if talk.turns.isEmpty { send() } }
        .onDisappear { sending?.cancel() }
    }

    private var ending: some View {
        VStack(spacing: 10) {
            Text("先聊到这里吧。").foregroundStyle(theme.quiet)
            Button("好，去过今天") {
                life.saying = nil
                life.goLive()
            }
            .buttonStyle(Pill(theme: theme))
            if let first, first.unicodeScalars.count <= 80 {
                Text("想把开头那句记下来，它是：").font(.footnote).foregroundStyle(theme.quiet)
                HStack(spacing: 10) { KeepButtons(life: life, theme: theme, text: first) }
            }
        }
    }

    private func send() {
        let text = String(talk.draft.prefix(1000))
        talk.draft = ""
        sending = Task { await talk.say(text) }
    }
}
