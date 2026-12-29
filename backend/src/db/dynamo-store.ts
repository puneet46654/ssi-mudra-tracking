import { DescribeTableCommand, DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DeleteCommand, DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand, TransactWriteCommand, UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import { ConditionFailed, type Condition, type Item, type Key, type Query, type Store, type Write } from './store';

const RETRIES = 4;

export class DynamoStore implements Store {
  private readonly doc: DynamoDBDocumentClient;

  constructor(private readonly table: string, private readonly client = new DynamoDBClient({})) {
    this.doc = DynamoDBDocumentClient.from(client, { marshallOptions: { removeUndefinedValues: true } });
  }

  async get(key: Key): Promise<Item | undefined> {
    const { Item } = await this.doc.send(new GetCommand({ TableName: this.table, Key: { PK: key.PK, SK: key.SK }, ConsistentRead: true }));
    return Item as Item | undefined;
  }

  async query({ pk, index, begins, from, to, desc, limit }: Query): Promise<Item[]> {
    const names = { '#pk': index ? `${index}PK` : 'PK', '#sk': index ? `${index}SK` : 'SK' };
    const values: Record<string, unknown> = { ':pk': pk };
    let range = '';
    if (begins !== undefined) { range = ' AND begins_with(#sk, :a)'; values[':a'] = begins; }
    else if (from !== undefined && to !== undefined) { range = ' AND #sk BETWEEN :a AND :b'; values[':a'] = from; values[':b'] = to; }
    else if (from !== undefined) { range = ' AND #sk >= :a'; values[':a'] = from; }
    else if (to !== undefined) { range = ' AND #sk <= :b'; values[':b'] = to; }

    const items: Item[] = [];
    let ExclusiveStartKey: Record<string, unknown> | undefined;
    do {
      const page = await this.doc.send(new QueryCommand({
        TableName: this.table, IndexName: index,
        KeyConditionExpression: `#pk = :pk${range}`,
        ExpressionAttributeNames: range ? names : { '#pk': names['#pk'] },
        ExpressionAttributeValues: values,
        ScanIndexForward: !desc, Limit: limit ? limit - items.length : undefined, ExclusiveStartKey,
      }));
      items.push(...(page.Items ?? []) as Item[]);
      ExclusiveStartKey = page.LastEvaluatedKey;
    } while (ExclusiveStartKey && (!limit || items.length < limit));
    return items;
  }

  async write(...writes: Write[]): Promise<void> {
    if (!writes.length) return;
    const parts = writes.map((write) => this.command(write));
    for (let attempt = 1; ; attempt++) {
      try {
        if (parts.length === 1) {
          const [part] = parts;
          if (part!.Put) await this.doc.send(new PutCommand(part!.Put));
          else if (part!.Update) await this.doc.send(new UpdateCommand(part!.Update));
          else await this.doc.send(new DeleteCommand(part!.Delete!));
        } else {
          await this.doc.send(new TransactWriteCommand({ TransactItems: parts }));
        }
        return;
      } catch (err) {
        const { name, CancellationReasons: reasons } = err as { name?: string; CancellationReasons?: { Code?: string }[] };
        if (name === 'ConditionalCheckFailedException') throw new ConditionFailed([0]);
        if (name !== 'TransactionCanceledException' && name !== 'TransactionConflictException') throw err;
        const failed = (reasons ?? []).flatMap((reason, i) => (reason.Code === 'ConditionalCheckFailed' ? [i] : []));
        if (failed.length) throw new ConditionFailed(failed);
        // Another request touched the same item at the same moment: try again shortly.
        const busy = name === 'TransactionConflictException' || (reasons ?? []).some((reason) => reason.Code === 'TransactionConflict');
        if (!busy || attempt >= RETRIES) throw err;
        await new Promise((resolve) => setTimeout(resolve, attempt * 40 + Math.random() * 60));
      }
    }
  }

  async status() {
    const { Table } = await this.client.send(new DescribeTableCommand({ TableName: this.table }));
    return { table: this.table, status: Table?.TableStatus ?? 'UNKNOWN' };
  }

  /** Every attribute name goes through a placeholder, so DynamoDB's reserved words can't break a write. */
  private command(write: Write): { Put?: any; Update?: any; Delete?: any } {
    const names: Record<string, string> = {};
    const values: Record<string, unknown> = {};
    const name = (attr: string) => {
      const known = Object.keys(names).find((alias) => names[alias] === attr);
      if (known) return known;
      const alias = `#n${Object.keys(names).length}`;
      names[alias] = attr;
      return alias;
    };
    const value = (v: unknown) => {
      const alias = `:v${Object.keys(values).length}`;
      values[alias] = v;
      return alias;
    };
    const condition = this.condition(write.if, name, value);
    const common = () => ({
      TableName: this.table,
      ...(condition ? { ConditionExpression: condition } : {}),
      ...(Object.keys(names).length ? { ExpressionAttributeNames: names } : {}),
      ...(Object.keys(values).length ? { ExpressionAttributeValues: values } : {}),
    });
    if ('put' in write) return { Put: { ...common(), Item: write.put } };
    if ('delete' in write) return { Delete: { ...common(), Key: write.delete } };

    const set = Object.entries(write.set ?? {}).filter(([, v]) => v !== undefined).map(([k, v]) => `${name(k)} = ${value(v)}`);
    const remove = [...(write.remove ?? []), ...Object.entries(write.set ?? {}).filter(([, v]) => v === undefined).map(([k]) => k)].map(name);
    const add = Object.entries(write.add ?? {}).map(([k, v]) => `${name(k)} ${value(v)}`);
    const expression = [
      set.length && `SET ${set.join(', ')}`, remove.length && `REMOVE ${remove.join(', ')}`, add.length && `ADD ${add.join(', ')}`,
    ].filter(Boolean).join(' ');
    return { Update: { ...common(), Key: write.update, UpdateExpression: expression } };
  }

  private condition(condition: Condition | undefined, name: (attr: string) => string, value: (v: unknown) => string): string {
    if (!condition) return '';
    const parts: string[] = [];
    if (condition.exists === true) parts.push(`attribute_exists(${name('PK')})`);
    if (condition.exists === false) parts.push(`attribute_not_exists(${name('PK')})`);
    for (const [attr, v] of Object.entries(condition.equals ?? {})) {
      parts.push(v === undefined ? `attribute_not_exists(${name(attr)})` : `${name(attr)} = ${value(v)}`);
    }
    return parts.join(' AND ');
  }
}
