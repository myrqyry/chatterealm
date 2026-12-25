class CommandProcessor {
  public isCommand(message: string): boolean {
    return message.startsWith('!');
  }

  public getPresetCommands(): string[] {
    return [
      '!help',
      '!spawn mochi',
      '!spawn bao',
      '!spawn kiko',
      '!move up',
      '!move down',
      '!move left',
      '!move right',
      '!status'
    ];
  }

  // Future command parsing and execution logic could go here.
  // For now, it simply identifies commands and provides preset ones.
}

export const commandProcessor = new CommandProcessor();