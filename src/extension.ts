import * as vscode from 'vscode';
import * as path from 'path';

const CTX = 'closeFlow.pending';

let statusItem: vscode.StatusBarItem | undefined;
let resolveCurrent: ((choice: 'save' | 'discard' | 'cancel') => void) | undefined;

async function setPending(pending: boolean) {
  await vscode.commands.executeCommand('setContext', CTX, pending);
  if (pending) {
    if (!statusItem) {
      statusItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 10000);
    }
    statusItem.text = '$(alert) Space: discard  ·  Enter: save  ·  Esc: cancel';
    statusItem.show();
  } else {
    statusItem?.hide();
  }
}

function finish(choice: 'save' | 'discard' | 'cancel') {
  if (resolveCurrent) {
    const r = resolveCurrent;
    resolveCurrent = undefined;
    r(choice);
  }
}

export function activate(context: vscode.ExtensionContext) {
  context.subscriptions.push(
    vscode.commands.registerCommand('closeFlow.close', async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor || !editor.document.isDirty) {
        await vscode.commands.executeCommand('workbench.action.closeActiveEditor');
        return;
      }
      if (resolveCurrent) return;

      const filename = path.basename(editor.document.fileName);

      const choice = await new Promise<'save' | 'discard' | 'cancel'>((resolve) => {
        resolveCurrent = resolve;
        const qp = vscode.window.createQuickPick();
        qp.title = `Do you want to save the changes made to ${filename}?`;
        qp.placeholder = "Your changes will be lost if you don't save them";
        const saveItem = { label: '$(save) Save', description: 'Enter' };
        const discardItem = { label: "$(discard) Don't Save", description: 'Space' };
        const cancelItem = { label: '$(close) Cancel', description: 'Esc' };
        qp.items = [saveItem, discardItem, cancelItem];
        qp.activeItems = [saveItem];
        qp.canSelectMany = false;
        qp.matchOnDescription = false;
        qp.matchOnDetail = false;
        qp.ignoreFocusOut = true;

        qp.onDidChangeValue((v) => {
          if (v.includes(' ')) {
            finish('discard');
            qp.hide();
          } else if (v.length > 0) {
            qp.value = '';
          }
        });
        qp.onDidAccept(() => {
          const picked = qp.activeItems[0]?.label ?? '';
          if (picked.includes("Don't")) finish('discard');
          else if (picked.includes('Cancel')) finish('cancel');
          else finish('save');
          qp.hide();
        });
        qp.onDidHide(() => {
          qp.dispose();
          if (resolveCurrent) finish('cancel');
        });
        qp.show();
      });

      if (choice === 'save') {
        await editor.document.save();
        await vscode.window.showTextDocument(editor.document, { preserveFocus: false });
        await vscode.commands.executeCommand('workbench.action.closeActiveEditor');
      } else if (choice === 'discard') {
        await vscode.window.showTextDocument(editor.document, { preserveFocus: false });
        await vscode.commands.executeCommand('workbench.action.revertAndCloseActiveEditor');
      }
    }),

    vscode.commands.registerCommand('closeFlow.discard', () => finish('discard')),
    vscode.commands.registerCommand('closeFlow.save', () => finish('save')),
    vscode.commands.registerCommand('closeFlow.cancel', () => finish('cancel')),

    vscode.window.onDidChangeActiveTextEditor(() => {
      if (resolveCurrent) finish('cancel');
    }),
  );
}

export function deactivate() {
  statusItem?.dispose();
}
