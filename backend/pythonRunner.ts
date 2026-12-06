import { spawn } from 'node:child_process';
import path from 'node:path';
import type { ClassifiedCoin, CurrencyCode, PythonSummary } from '../src/lib/types';

export function runPythonMonetaryCalculation(
  currency: CurrencyCode,
  coins: ClassifiedCoin[]
): Promise<PythonSummary> {
  return new Promise((resolve, reject) => {
    const scriptPath = path.resolve(process.cwd(), 'backend/calculate_coins.py');
    const child = spawn('python3', [scriptPath], {
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';

    child.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString('utf8');
    });

    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8');
    });

    child.on('error', (err) => {
      reject(new Error(`Failed to start Python engine: ${err.message}`));
    });

    child.on('close', (code) => {
      if (code !== 0) {
        reject(new Error(`Python script exited with code ${code}: ${stderr || stdout}`));
        return;
      }
      try {
        const parsed = JSON.parse(stdout) as PythonSummary;
        resolve(parsed);
      } catch (err) {
        reject(new Error(`Failed to parse Python output: ${(err as Error).message}`));
      }
    });

    child.stdin.write(JSON.stringify({ currency, coins }));
    child.stdin.end();
  });
}
