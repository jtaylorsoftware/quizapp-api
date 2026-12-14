import { z } from 'zod'
import { schemaErrors } from '@test-helpers/validation'
import {
  authorizeUserBody,
  checkEmail,
  checkPassword,
  checkRole,
  checkUsername,
  registerUserBody,
} from './user'

describe('user validators', () => {
  describe('checkRole', () => {
    const roleBody = z.object({ role: checkRole })

    it.each(['teacher', 'student'])('should pass %p', (role) => {
      expect(schemaErrors(roleBody, { role })).toEqual([])
    })

    it.each([undefined, null, '', 'admin', ['teacher'], 1])(
      'should report role %p once',
      (role) => {
        expect(schemaErrors(roleBody, { role })).toHaveLength(1)
      }
    )
  })

  describe('checkEmail', () => {
    const emailBody = z.object({ email: checkEmail })

    it('should pass an email', () => {
      expect(schemaErrors(emailBody, { email: 'user@example.com' })).toEqual([])
    })

    it.each([undefined, 'not-an-email', ['user@example.com'], 5])(
      'should report email %p once',
      (email) => {
        expect(schemaErrors(emailBody, { email })).toHaveLength(1)
      }
    )
  })

  describe('checkUsername and checkPassword', () => {
    it.each([
      ['username', checkUsername, 'username1'],
      ['password', checkPassword, 'password'],
    ])('should accept only a string %s', (field, check, valid) => {
      const body = z.object({ [field]: check })
      expect(schemaErrors(body, { [field]: valid })).toEqual([])
      for (const value of [undefined, [valid], 12345678]) {
        expect(schemaErrors(body, { [field]: value })).toHaveLength(1)
      }
    })

    it('should report a username that breaks several rules once', () => {
      expect(
        schemaErrors(z.object({ username: checkUsername }), { username: 'ab!' })
      ).toHaveLength(1)
    })
  })

  describe('auth fields', () => {
    it.each(['username', 'password'])(
      'should accept only a non-empty string %s',
      (field) => {
        const valid = { username: 'value', password: 'value' }
        expect(schemaErrors(authorizeUserBody, valid)).toEqual([])
        for (const value of [undefined, '', ['value'], 12345, 'a'.repeat(51)]) {
          expect(
            schemaErrors(authorizeUserBody, { ...valid, [field]: value })
          ).toEqual([expect.objectContaining({ field })])
        }
      }
    )
  })

  describe('registerUserBody', () => {
    it('should report every missing field in order', () => {
      expect(
        schemaErrors(registerUserBody, {}).map((error) => error.field)
      ).toEqual(['username', 'email', 'password', 'role'])
    })
  })
})
